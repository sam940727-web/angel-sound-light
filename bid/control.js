/* ============================================================
   竞标控制台逻辑 (control.html)
   ============================================================ */
(function () {
  'use strict';
  var BC = window.BidCommon;
  var pin = BC.getPinFromUrl();
  var eventData = null;
  var unsubscribe = null;

  var pinGate = document.getElementById('pinGate');
  var pinError = document.getElementById('pinError');
  var app = document.getElementById('app');

  function itemCount() {
    return eventData && eventData.items ? Object.keys(eventData.items).length : 0;
  }

  function render() {
    if (!eventData) return;
    var idx = eventData.currentIndex || 0;
    var n = itemCount();
    var item = eventData.items[String(idx)] || {};

    document.getElementById('eventName').textContent = eventData.name || '竞标宴会';
    document.getElementById('pinTag').textContent = 'PIN ' + pin;
    document.getElementById('progressTxt').textContent = '第 ' + (idx + 1) + ' / ' + n + ' 样';
    document.getElementById('itemName').textContent = item.name || '—';
    document.getElementById('itemStart').textContent = '起标价 ' + BC.fmt(item.startPrice);
    document.getElementById('curPrice').textContent = BC.fmt(item.currentPrice);
    document.getElementById('itemPhoto').style.backgroundImage = item.imageUrl ? "url('" + item.imageUrl + "')" : 'none';

    var isSold = item.status === 'sold';
    document.getElementById('itemPhoto').classList.toggle('is-sold', isSold);
    var soldBadge = document.getElementById('soldBadge');
    soldBadge.classList.toggle('hidden', !isSold);
    if (isSold) document.getElementById('soldPriceTxt').textContent = BC.fmt(item.soldPrice);

    var priceInput = document.getElementById('priceInput');
    if (document.activeElement !== priceInput) priceInput.value = item.currentPrice || 0;

    document.getElementById('priceForm').querySelector('button').disabled = isSold;
    priceInput.disabled = isSold;
    document.getElementById('soldBtn').classList.toggle('hidden', isSold);
    document.getElementById('undoRow').classList.toggle('hidden', !isSold);

    document.getElementById('prevBtn').disabled = idx <= 0;
    document.getElementById('nextBtn').disabled = idx >= n - 1;

    var dots = document.getElementById('dots');
    dots.innerHTML = '';
    for (var i = 0; i < n; i++) {
      var d = document.createElement('button');
      d.className = 'dot' + (i === idx ? ' is-current' : '') + (      (eventData.items[String(i)] || {}).status === 'sold' ? ' is-sold' : '');
      d.type = 'button';
      d.setAttribute('aria-label', '第 ' + (i + 1) + ' 样');
      d.dataset.idx = i;
      d.addEventListener('click', function () { goTo(+this.dataset.idx); });
      dots.appendChild(d);
    }

    document.getElementById('displayLink').href = 'display.html?pin=' + pin;
    var eb = document.getElementById('editBox');
    if (eb.open && idx !== editIdx) fillEditForm();

    var nsr = document.getElementById('nameSizeRange');
    if (document.activeElement !== nsr) {
      nsr.value = eventData.nameSize || 100;
      document.getElementById('nameSizeTxt').textContent = nsr.value + '%';
    }

    var activeTheme = eventData.theme || window.BID_THEME_DEFAULT;
    document.querySelectorAll('#themeGrid .theme-opt').forEach(function (b) {
      b.classList.toggle('is-active', b.dataset.theme === activeTheme);
    });
    var activeFrame = eventData.frame || window.BID_FRAME_DEFAULT;
    document.querySelectorAll('#frameGrid .theme-opt').forEach(function (b) {
      b.classList.toggle('is-active', b.dataset.frame === activeFrame);
    });

    var soundOn = eventData.sound !== false;
    var vol = eventData.volume == null ? 80 : eventData.volume;
    document.getElementById('soundToggle').checked = soundOn;
    document.getElementById('soundTxt').textContent = soundOn ? '音效：开' : '音效：关';
    var volRange = document.getElementById('volRange');
    if (document.activeElement !== volRange) {
      volRange.value = vol;
      document.getElementById('volTxt').textContent = vol;
    }
    document.getElementById('sfxGrid').classList.toggle('is-off', !soundOn);
  }

  function buildSoundPanel() {
    var grid = document.getElementById('sfxGrid');
    (window.BID_SFX || []).forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'sfx-btn';
      b.innerHTML = '<span class="si"></span><span class="sn"></span><span class="sd"></span>';
      b.querySelector('.si').textContent = s.icon;
      b.querySelector('.sn').textContent = s.name;
      b.querySelector('.sd').textContent = s.desc;
      b.addEventListener('click', function () {
        if (!eventData) return;
        if (eventData.sound === false) { BC.showToast('音效目前是关闭的，请先打开'); return; }
        BC.updateFields(pin, { sfx: { type: s.id, at: Date.now() } })
          .then(function () { BC.showToast(s.icon + ' 大屏幕播放「' + s.name + '」'); })
          .catch(function (e) { BC.showToast('播放失败：' + e.message); });
      });
      grid.appendChild(b);
    });

    document.getElementById('soundToggle').addEventListener('change', function () {
      var on = this.checked;
      BC.updateFields(pin, { sound: on })
        .then(function () { BC.showToast(on ? '🔊 大屏幕音效已打开' : '🔇 大屏幕音效已关闭'); })
        .catch(function (e) { BC.showToast('更换失败：' + e.message); });
    });

    var volRange = document.getElementById('volRange');
    volRange.addEventListener('input', function () {
      document.getElementById('volTxt').textContent = this.value;
    });
    volRange.addEventListener('change', function () {
      var v = +this.value;
      BC.updateFields(pin, { volume: v })
        .then(function () { BC.showToast('音量调到 ' + v); })
        .catch(function (e) { BC.showToast('更换失败：' + e.message); });
    });
  }

  function pickerButton(name, desc, swatch) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'theme-opt';
    var tn = document.createElement('span');
    tn.className = 'tn';
    tn.textContent = name;
    var td = document.createElement('span');
    td.className = 'td';
    td.textContent = desc;
    b.appendChild(swatch); b.appendChild(tn); b.appendChild(td);
    return b;
  }

  function buildFramePicker() {
    var grid = document.getElementById('frameGrid');
    (window.BID_FRAMES || []).forEach(function (fr) {
      var sw = document.createElement('span');
      sw.className = 'fsw';
      var wrap = document.createElement('span');
      wrap.className = 'frame-wrap';
      wrap.style.display = 'block';
      wrap.innerHTML = '<span class="fp-photo" style="display:block"></span><span class="frame-deco"></span>';
      sw.appendChild(wrap);
      window.BidFrame.apply(wrap, fr.id);
      var b = pickerButton(fr.name, fr.desc, sw);
      b.dataset.frame = fr.id;
      b.addEventListener('click', function () {
        if (!eventData) return;
        BC.updateFields(pin, { frame: fr.id })
          .then(function () { BC.showToast('照片框已换成「' + fr.name + '」'); })
          .catch(function (e) { BC.showToast('更换失败：' + e.message); });
      });
      grid.appendChild(b);
    });
  }

  function buildThemePicker() {
    var grid = document.getElementById('themeGrid');
    (window.BID_THEMES || []).forEach(function (th) {
      var sw = document.createElement('span');
      sw.className = 'sw sw-' + th.id;
      var b = pickerButton(th.name, th.desc, sw);
      b.dataset.theme = th.id;
      b.addEventListener('click', function () {
        if (!eventData) return;
        BC.updateFields(pin, { theme: th.id })
          .then(function () { BC.showToast('大屏幕背景已换成「' + th.name + '」'); })
          .catch(function (e) { BC.showToast('更换失败：' + e.message); });
      });
      grid.appendChild(b);
    });
  }

  function goTo(idx) {
    var n = itemCount();
    if (idx < 0 || idx >= n) return;
    BC.updateFields(pin, { currentIndex: idx }).catch(function (e) {
      BC.showToast('切换失败：' + e.message);
    });
  }

  function startApp() {
    pinGate.classList.add('hidden');
    app.classList.remove('hidden');
    if (unsubscribe) unsubscribe();
    unsubscribe = BC.subscribeEvent(
      pin,
      function (data) {
        if (!data) {
          BC.showToast('找不到此宴会数据');
          return;
        }
        eventData = data;
        render();
      },
      function () { BC.showToast('连线出现问题，请检查网络'); }
    );
  }

  async function tryPin(p) {
    pinError.textContent = '';
    try {
      var data = await BC.loadEvent(p);
      if (!data) {
        pinError.textContent = '找不到此宴会，请检查 PIN 码是否正确。';
        return;
      }
      pin = p;
      var url = new URL(location.href);
      url.searchParams.set('pin', p);
      history.replaceState(null, '', url);
      startApp();
    } catch (e) {
      pinError.textContent = '连线失败：' + e.message;
    }
  }

  document.getElementById('priceForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var idx = eventData.currentIndex || 0;
    var val = Math.max(0, Math.round(+document.getElementById('priceInput').value || 0));
    var field = {};
    field['items.' + idx + '.currentPrice'] = val;
    BC.updateFields(pin, field)
      .then(function () { BC.showToast('价格已更新为 ' + BC.fmt(val)); })
      .catch(function (e2) { BC.showToast('更新失败：' + e2.message); });
  });

  document.getElementById('soldBtn').addEventListener('click', function () {
    var idx = eventData.currentIndex || 0;
    var item = eventData.items[String(idx)];
    if (!confirm('确定要以 ' + BC.fmt(item.currentPrice) + ' 成交「' + item.name + '」吗？\n成交后价格将会锁定。')) return;
    var field = {};
    field['items.' + idx + '.status'] = 'sold';
    field['items.' + idx + '.soldPrice'] = item.currentPrice;
    BC.updateFields(pin, field)
      .then(function () { BC.showToast('✓ 已成交'); })
      .catch(function (e) { BC.showToast('操作失败：' + e.message); });
  });

  document.getElementById('undoBtn').addEventListener('click', function () {
    var idx = eventData.currentIndex || 0;
    if (!confirm('确定要撤销成交，重新开标吗？')) return;
    var field = {};
    field['items.' + idx + '.status'] = 'pending';
    field['items.' + idx + '.soldPrice'] = null;
    BC.updateFields(pin, field).catch(function (e) { BC.showToast('操作失败：' + e.message); });
  });

  document.getElementById('prevBtn').addEventListener('click', function () { goTo((eventData.currentIndex || 0) - 1); });
  document.getElementById('nextBtn').addEventListener('click', function () { goTo((eventData.currentIndex || 0) + 1); });

  var addThumb = document.getElementById('addThumb');
  var addFile = document.getElementById('addFile');
  if (addThumb.tagName !== 'LABEL') addThumb.addEventListener('click', function () { addFile.click(); });
  addFile.addEventListener('change', function () {
    var f = addFile.files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      addThumb.style.backgroundImage = "url('" + reader.result + "')";
      addThumb.textContent = '';
    };
    reader.readAsDataURL(f);
  });

  document.getElementById('addForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    var nameEl = document.getElementById('addName');
    var priceEl = document.getElementById('addPrice');
    var name = nameEl.value.trim();
    var price = Math.round(+priceEl.value);
    var file = addFile.files[0];
    if (!file || !name || !(price > 0)) { BC.showToast('请填妥：照片、名称、起标价（大于 0）'); return; }
    var btn = document.getElementById('addBtn');
    btn.disabled = true;
    btn.textContent = '添加中…';
    try {
      var idx = await BC.addItem(pin, name, price, file);
      BC.showToast('✓ 已添加「' + name + '」为第 ' + (idx + 1) + ' 样');
      nameEl.value = '';
      priceEl.value = '';
      addFile.value = '';
      addThumb.style.backgroundImage = '';
      addThumb.innerHTML = '点击上传<br>照片';
    } catch (err) {
      BC.showToast('添加失败：' + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = '添加标品';
    }
  });

  /* ---------- 修改当前标品 ---------- */
  var editBox = document.getElementById('editBox');
  var editThumb = document.getElementById('editThumb');
  var editFile = document.getElementById('editFile');
  var editIdx = null;

  function fillEditForm() {
    var idx = eventData.currentIndex || 0;
    var item = eventData.items[String(idx)] || {};
    editIdx = idx;
    document.getElementById('editName').value = item.name || '';
    document.getElementById('editStart').value = item.startPrice || '';
    editFile.value = '';
    editThumb.style.backgroundImage = item.imageUrl ? "url('" + item.imageUrl + "')" : '';
    editThumb.innerHTML = item.imageUrl ? '' : '点击更换<br>照片';
  }
  editBox.addEventListener('toggle', function () { if (editBox.open && eventData) fillEditForm(); });
  editFile.addEventListener('change', function () {
    var f = editFile.files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      editThumb.style.backgroundImage = "url('" + reader.result + "')";
      editThumb.textContent = '';
    };
    reader.readAsDataURL(f);
  });

  document.getElementById('editForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    var idx = editIdx;
    var item = eventData.items[String(idx)];
    if (!item) return;
    var name = document.getElementById('editName').value.trim();
    var start = Math.round(+document.getElementById('editStart').value);
    if (!name || !(start > 0)) { BC.showToast('请填妥名称和起标价（大于 0）'); return; }
    var btn = document.getElementById('editBtn');
    btn.disabled = true;
    btn.textContent = '保存中…';
    try {
      var f = {};
      f['items.' + idx + '.name'] = name;
      f['items.' + idx + '.startPrice'] = start;
      // 还没开始叫价（当前价仍等于旧起标价）时，当前价跟着起标价一起改
      if (item.status !== 'sold' && item.currentPrice === item.startPrice) f['items.' + idx + '.currentPrice'] = start;
      if (editFile.files[0]) f['items.' + idx + '.imageUrl'] = await BC.resizeImage(editFile.files[0]);
      await BC.updateFields(pin, f);
      BC.showToast('✓ 已保存修改');
      editBox.open = false;
    } catch (err) {
      BC.showToast('保存失败：' + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = '保存修改';
    }
  });

  /* ---------- 调整排列顺序 ---------- */
  var moving = false;
  async function moveCurrent(to) {
    if (!eventData || moving) return;
    var from = eventData.currentIndex || 0;
    var n = itemCount();
    if (!(to >= 0 && to < n)) { BC.showToast('请输入 1 到 ' + n + ' 之间的位置'); return; }
    if (to === from) return;
    moving = true;
    document.getElementById('moveBtn').disabled = true;
    try {
      await BC.moveItem(pin, from, to);
      BC.showToast('✓ 已从第 ' + (from + 1) + ' 样移到第 ' + (to + 1) + ' 样');
      document.getElementById('moveInput').value = '';
    } catch (err) {
      BC.showToast('移动失败：' + err.message);
    } finally {
      moving = false;
      document.getElementById('moveBtn').disabled = false;
    }
  }
  document.getElementById('moveForm').addEventListener('submit', function (e) {
    e.preventDefault();
    moveCurrent(Math.round(+document.getElementById('moveInput').value) - 1);
  });
  document.getElementById('moveUpBtn').addEventListener('click', function () { moveCurrent((eventData.currentIndex || 0) - 1); });
  document.getElementById('moveDownBtn').addEventListener('click', function () { moveCurrent((eventData.currentIndex || 0) + 1); });

  var nameSizeRange = document.getElementById('nameSizeRange');
  function saveNameSize(v) {
    document.getElementById('nameSizeTxt').textContent = v + '%';
    BC.updateFields(pin, { nameSize: v }).catch(function (e) { BC.showToast('更换失败：' + e.message); });
  }
  // 拖动时即时同步（节流），让大屏幕实时看到效果
  var nsTimer = null;
  nameSizeRange.addEventListener('input', function () {
    var v = +this.value;
    document.getElementById('nameSizeTxt').textContent = v + '%';
    clearTimeout(nsTimer);
    nsTimer = setTimeout(function () { saveNameSize(v); }, 150);
  });
  document.getElementById('nameSizeReset').addEventListener('click', function () {
    nameSizeRange.value = 100;
    saveNameSize(100);
  });

  buildThemePicker();
  buildFramePicker();
  buildSoundPanel();
  BC.wirePinInputs(document.getElementById('pinInputs'), tryPin);

  if (pin) {
    BC.loadEvent(pin).then(function (data) {
      if (data) startApp();
      else pinError.textContent = '找不到此宴会，请检查 PIN 码是否正确。';
    });
  }
})();
