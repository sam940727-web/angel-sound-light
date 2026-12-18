/* ============================================================
   竞标系统共用函式（control.html / display.html 共用）
   ============================================================ */
window.BidCommon = (function () {
  // 图片改以 Base64 直接存在每样物品自己的文件里（items 子集合），
  // 避免整场宴会塞进单一文件超过 Firestore 1MB 大小限制，
  // 也不需要 Firebase Storage（不用绑信用卡 / 开 Blaze 付费方案）。
  function col() {
    return db.collection('events');
  }

  function itemsCol(pin) {
    return col().doc(pin).collection('items');
  }

  function getPinFromUrl() {
    var m = location.search.match(/[?&]pin=(\d{6})/);
    return m ? m[1] : '';
  }

  async function loadEvent(pin) {
    await window.authReady;
    var snap = await col().doc(pin).get();
    if (!snap.exists) return null;
    var data = snap.data();
    var itemsSnap = await itemsCol(pin).get();
    var items = {};
    itemsSnap.forEach(function (d) { items[d.id] = d.data(); });
    data.items = items;
    return data;
  }

  function subscribeEvent(pin, cb, onError) {
    var eventDoc = null;
    var items = {};
    var gotEvent = false;
    function emit() {
      if (!gotEvent) return;
      if (!eventDoc) { cb(null); return; }
      var merged = Object.assign({}, eventDoc, { items: items });
      cb(merged);
    }
    var unsubEvent = col().doc(pin).onSnapshot(
      function (snap) {
        gotEvent = true;
        eventDoc = snap.exists ? snap.data() : null;
        emit();
      },
      function (err) {
        console.error(err);
        if (onError) onError(err);
      }
    );
    var unsubItems = itemsCol(pin).onSnapshot(
      function (snap) {
        var next = {};
        snap.forEach(function (d) { next[d.id] = d.data(); });
        items = next;
        emit();
      },
      function (err) {
        console.error(err);
        if (onError) onError(err);
      }
    );
    return function () { unsubEvent(); unsubItems(); };
  }

  // data 可以混合「事件层级」字段（如 currentIndex）与
  // 「物品层级」字段（如 'items.0.currentPrice'），会自动拆分写到对的文件。
  function updateFields(pin, data) {
    var eventPatch = {};
    var itemPatches = {};
    Object.keys(data).forEach(function (k) {
      var m = k.match(/^items\.(\d+)\.(.+)$/);
      if (m) {
        var idx = m[1], field = m[2];
        if (!itemPatches[idx]) itemPatches[idx] = {};
        itemPatches[idx][field] = data[k];
      } else {
        eventPatch[k] = data[k];
      }
    });
    var ops = [];
    if (Object.keys(eventPatch).length) ops.push(col().doc(pin).update(eventPatch));
    Object.keys(itemPatches).forEach(function (idx) {
      ops.push(itemsCol(pin).doc(idx).update(itemPatches[idx]));
    });
    return Promise.all(ops);
  }

  // 压缩图片为 Base64 JPEG（远低于 Firestore 单一文件 1MB 上限）
  function resizeImage(file) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      var url = URL.createObjectURL(file);
      img.onload = function () {
        URL.revokeObjectURL(url);
        var scale = Math.min(1, 1000 / img.width);
        var canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        try { resolve(canvas.toDataURL('image/jpeg', 0.6)); } catch (e) { reject(e); }
      };
      img.onerror = function () { reject(new Error('无法读取图片')); };
      img.src = url;
    });
  }

  // 在现有宴会最后面追加一样物品，返回新物品的索引
  async function addItem(pin, name, startPrice, file) {
    var dataUrl = await resizeImage(file);
    var snap = await itemsCol(pin).get();
    var next = 0;
    snap.forEach(function (d) { next = Math.max(next, +d.id + 1); });
    await itemsCol(pin).doc(String(next)).set({
      name: name,
      startPrice: startPrice,
      currentPrice: startPrice,
      imageUrl: dataUrl,
      status: 'pending',
      soldPrice: null,
    });
    return next;
  }

  // 把第 from 样移到第 to 样（0 起算），其余顺延；currentIndex 跟着原本正在竞标的物品走
  async function moveItem(pin, from, to) {
    var evSnap = await col().doc(pin).get();
    var cur = (evSnap.data() || {}).currentIndex || 0;
    var snap = await itemsCol(pin).get();
    var list = [];
    snap.forEach(function (d) { list.push({ id: +d.id, data: d.data() }); });
    list.sort(function (a, b) { return a.id - b.id; });
    if (from < 0 || from >= list.length || to < 0 || to >= list.length || from === to) return;
    var curItem = list[cur];
    var moved = list.splice(from, 1)[0];
    list.splice(to, 0, moved);
    var lo = Math.min(from, to), hi = Math.max(from, to);
    // 分批写入，避免单次提交太大（每样都含 Base64 图片）
    var batch = db.batch(), count = 0, commits = [];
    for (var i = lo; i <= hi; i++) {
      batch.set(itemsCol(pin).doc(String(i)), list[i].data);
      if (++count >= 15) { commits.push(batch.commit()); batch = db.batch(); count = 0; }
    }
    var newCur = list.indexOf(curItem);
    batch.update(col().doc(pin), { currentIndex: newCur < 0 ? cur : newCur });
    commits.push(batch.commit());
    await Promise.all(commits);
  }

  // Wires up a row of 6 single-digit <input> boxes with auto-advance / backspace / paste support.
  // Calls onComplete(pinString) once all 6 digits are filled.
  function wirePinInputs(container, onComplete) {
    var inputs = Array.prototype.slice.call(container.querySelectorAll('input'));
    function currentValue() {
      return inputs.map(function (i) { return i.value; }).join('');
    }
    function check() {
      var v = currentValue();
      if (v.length === 6 && /^\d{6}$/.test(v)) onComplete(v);
    }
    inputs.forEach(function (inp, idx) {
      inp.addEventListener('input', function () {
        inp.value = inp.value.replace(/\D/g, '').slice(-1);
        if (inp.value && inputs[idx + 1]) inputs[idx + 1].focus();
        check();
      });
      inp.addEventListener('keydown', function (e) {
        if (e.key === 'Backspace' && !inp.value && inputs[idx - 1]) {
          inputs[idx - 1].focus();
        }
      });
      inp.addEventListener('paste', function (e) {
        var text = (e.clipboardData || window.clipboardData).getData('text').replace(/\D/g, '');
        if (!text) return;
        e.preventDefault();
        text.slice(0, 6).split('').forEach(function (ch, i) {
          if (inputs[i]) inputs[i].value = ch;
        });
        var last = Math.min(text.length, 6) - 1;
        if (inputs[last]) inputs[last].focus();
        check();
      });
    });
    if (inputs[0]) inputs[0].focus();
  }

  function fmt(n) {
    return 'RM ' + Number(n || 0).toLocaleString('en-US');
  }

  function showToast(msg, ms) {
    var t = document.getElementById('toastMsg');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.classList.remove('show'); }, ms || 2600);
  }

  return {
    getPinFromUrl: getPinFromUrl,
    loadEvent: loadEvent,
    subscribeEvent: subscribeEvent,
    updateFields: updateFields,
    resizeImage: resizeImage,
    addItem: addItem,
    moveItem: moveItem,
    wirePinInputs: wirePinInputs,
    fmt: fmt,
    showToast: showToast,
  };
})();
