/*
 * app.js  -  Logika antarmuka Bucket Storage
 * Fitur: buat/hapus bucket, buat/hapus folder, unggah file (tombol & drag-drop),
 *        cari file/folder berdasarkan nama, unduh & buka file.
 */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* State                                                              */
  /* ------------------------------------------------------------------ */
  var state = {
    buckets: [],   // { id, created }
    folders: [],   // { id, bucket, path }
    files: [],     // { id, bucket, folder, name, size, type, modified, blob|url }
    bucket: null,  // nama bucket aktif
    path: '',      // folder aktif di dalam bucket ("" = root)
    query: ''
  };

  var $ = function (id) { return document.getElementById(id); };

  /* ------------------------------------------------------------------ */
  /* Helper                                                             */
  /* ------------------------------------------------------------------ */
  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'class') n.className = attrs[k];
      else if (k === 'text') n.textContent = attrs[k];
      else if (k.indexOf('on') === 0) n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) {
      if (c == null) return;
      n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return n;
  }

  function formatSize(b) {
    if (b < 1024) return b + ' B';
    if (b < 1048576) return (b / 1024).toFixed(1).replace(/\.0$/, '') + ' KB';
    if (b < 1073741824) return (b / 1048576).toFixed(1).replace(/\.0$/, '') + ' MB';
    return (b / 1073741824).toFixed(2) + ' GB';
  }

  function formatDate(ts) {
    var d = new Date(ts);
    var p = function (n) { return n < 10 ? '0' + n : '' + n; };
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function extOf(name) {
    var i = name.lastIndexOf('.');
    return i < 0 ? '' : name.slice(i + 1).toLowerCase();
  }

  function iconFor(name) {
    var e = extOf(name);
    if (e === 'pdf') return el('span', { class: 'ico pdf', text: 'PDF' });
    if (e === 'doc' || e === 'docx') return el('span', { class: 'ico docx', text: 'DOC' });
    if (e === 'xls' || e === 'xlsx') return el('span', { class: 'ico xlsx', text: 'XLS' });
    if (e === 'jpg' || e === 'jpeg' || e === 'png') return el('span', { class: 'ico jpg', text: 'IMG' });
    return el('span', { class: 'ico other', text: (e || 'FILE').slice(0, 4).toUpperCase() });
  }

  function folderIcon() { return el('span', { class: 'ico folder', text: '📁' }); }

  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  function filesOfBucket(b) { return state.files.filter(function (f) { return f.bucket === b; }); }
  function foldersOfBucket(b) { return state.folders.filter(function (f) { return f.bucket === b; }); }

  /* ------------------------------------------------------------------ */
  /* Modal                                                              */
  /* ------------------------------------------------------------------ */
  function showModal(opt) {
    return new Promise(function (resolve) {
      var overlay = $('modalOverlay'), input = $('modalInput'), err = $('modalError');
      var ok = $('modalOk'), cancel = $('modalCancel');
      $('modalTitle').textContent = opt.title;
      $('modalMessage').textContent = opt.message || '';
      $('modalMessage').style.display = opt.message ? '' : 'none';
      input.style.display = opt.input ? '' : 'none';
      input.value = opt.value || '';
      input.placeholder = opt.placeholder || '';
      err.textContent = '';
      ok.textContent = opt.okText || 'OK';
      ok.className = 'btn btn-primary' + (opt.danger ? ' danger' : '');
      overlay.hidden = false;
      if (opt.input) { input.focus(); input.select(); } else { ok.focus(); }

      function close(result) {
        overlay.hidden = true;
        ok.onclick = cancel.onclick = null;
        document.removeEventListener('keydown', onKey, true);
        overlay.onmousedown = null;
        resolve(result);
      }
      function submit() {
        if (opt.input) {
          var val = input.value.trim();
          var msg = opt.validate ? opt.validate(val) : '';
          if (msg) { err.textContent = msg; input.focus(); return; }
          close(val);
        } else { close(true); }
      }
      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); close(null); }
        else if (e.key === 'Enter') { e.preventDefault(); submit(); }
      }
      ok.onclick = submit;
      cancel.onclick = function () { close(null); };
      overlay.onmousedown = function (e) { if (e.target === overlay) close(null); };
      document.addEventListener('keydown', onKey, true);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Seed (data awal)                                                   */
  /* ------------------------------------------------------------------ */
  function seedData() {
    var S = window.SEED;
    var now = Date.now();
    var jobs = [];
    S.buckets.forEach(function (name, i) {
      jobs.push(Store.put('buckets', { id: name, created: now - (S.buckets.length - i) * 86400000 }));
    });
    S.folders.forEach(function (f) {
      jobs.push(Store.put('folders', { id: f.bucket + '::' + f.path, bucket: f.bucket, path: f.path }));
    });
    S.files.forEach(function (f, i) {
      jobs.push(Store.put('files', {
        id: f.bucket + '::' + f.folder + '::' + f.name,
        bucket: f.bucket, folder: f.folder, name: f.name,
        size: f.size, type: f.type, modified: now - i * 3600000, url: f.url
      }));
    });
    jobs.push(Store.put('meta', { key: 'seeded', value: true }));
    return Promise.all(jobs);
  }

  function loadAll() {
    return Promise.all([Store.getAll('buckets'), Store.getAll('folders'), Store.getAll('files')]).then(function (r) {
      state.buckets = r[0].sort(function (a, b) { return a.created - b.created; });
      state.folders = r[1];
      state.files = r[2];
    });
  }

  /* ------------------------------------------------------------------ */
  /* Render                                                             */
  /* ------------------------------------------------------------------ */
  function render() {
    renderSidebar();
    renderMain();
  }

  function renderSidebar() {
    var ul = $('bucketList');
    ul.textContent = '';
    state.buckets.forEach(function (b) {
      var li = el('li', {
        class: b.id === state.bucket ? 'active' : '',
        tabindex: '0',
        'data-bucket': b.id,
        onclick: function () { selectBucket(b.id); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectBucket(b.id); } }
      }, [
        el('span', { text: b.id }),
        el('span', { class: 'count', text: String(filesOfBucket(b.id).length) })
      ]);
      ul.appendChild(li);
    });
    var total = state.files.reduce(function (s, f) { return s + f.size; }, 0);
    $('totalUsage').textContent = 'Total terpakai: ' + formatSize(total) + ' di ' + state.buckets.length + ' bucket';
  }

  function renderCrumbs() {
    var c = $('crumbs');
    c.textContent = '';
    if (!state.bucket) { c.appendChild(el('span', { class: 'current', text: 'Belum ada bucket' })); return; }
    var parts = state.path ? state.path.split('/') : [];
    var rootEl = parts.length
      ? el('a', { text: state.bucket, onclick: function () { navigate(''); } })
      : el('span', { text: state.bucket });
    c.appendChild(rootEl);
    parts.forEach(function (p, i) {
      c.appendChild(el('span', { class: 'sep', text: '/' }));
      var sub = parts.slice(0, i + 1).join('/');
      if (i < parts.length - 1) c.appendChild(el('a', { text: p, onclick: function () { navigate(sub); } }));
      else c.appendChild(el('span', { text: p }));
    });
  }

  function renderMain() {
    var has = !!state.bucket;
    ['btnNewFolder', 'btnUpload', 'btnDeleteBucket'].forEach(function (id) { $(id).disabled = !has; });
    $('searchInput').disabled = !has;
    renderCrumbs();

    var target = has ? state.bucket + '/' + (state.path ? state.path + '/' : '') : '-';
    $('dropTarget').textContent = target;

    var box = $('listing');
    box.textContent = '';
    if (!has) {
      box.appendChild(el('div', { class: 'empty', text: 'Belum ada bucket. Klik "Buat bucket" untuk memulai.' }));
      return;
    }
    if (state.query.trim()) renderSearch(box); else renderFolderView(box);
  }

  function header() {
    return el('div', { class: 'row head' }, [
      el('div', { text: 'Nama' }),
      el('div', { text: 'Ukuran' }),
      el('div', { class: 'hide-sm', text: 'Diubah' }),
      el('div', { style: 'text-align:right', text: 'Aksi' })
    ]);
  }

  function childFolders(bucket, path) {
    var prefix = path ? path + '/' : '';
    return state.folders.filter(function (f) {
      if (f.bucket !== bucket || f.path.indexOf(prefix) !== 0) return false;
      var rest = f.path.slice(prefix.length);
      return rest.length > 0 && rest.indexOf('/') < 0;
    }).sort(function (a, b) { return a.path.localeCompare(b.path); });
  }

  function countFilesIn(bucket, path) {
    return state.files.filter(function (f) {
      return f.bucket === bucket && (f.folder === path || f.folder.indexOf(path + '/') === 0);
    }).length;
  }

  function folderRow(f, whereText) {
    var name = f.path.split('/').pop();
    var n = countFilesIn(f.bucket, f.path);
    return el('div', { class: 'row', 'data-kind': 'folder', 'data-name': name }, [
      el('div', { class: 'cell-name' }, [
        folderIcon(),
        el('div', { style: 'min-width:0' }, [
          el('span', { class: 'label', text: name, onclick: function () { state.query = ''; $('searchInput').value = ''; navigate(f.path); } }),
          whereText ? el('span', { class: 'where', text: whereText }) : null
        ])
      ]),
      el('div', { class: 'cell-muted', text: n + ' file' }),
      el('div', { class: 'cell-muted hide-sm', text: '-' }),
      el('div', { class: 'cell-actions' }, [
        el('button', { text: 'Buka', onclick: function () { state.query = ''; $('searchInput').value = ''; navigate(f.path); } }),
        el('button', { class: 'del', text: 'Hapus', onclick: function () { deleteFolder(f); } })
      ])
    ]);
  }

  function fileRow(f, whereText) {
    return el('div', { class: 'row', 'data-kind': 'file', 'data-name': f.name }, [
      el('div', { class: 'cell-name' }, [
        iconFor(f.name),
        el('div', { style: 'min-width:0' }, [
          el('span', { class: 'label', text: f.name, title: f.name, onclick: function () { openFile(f); } }),
          whereText ? el('span', { class: 'where', text: whereText }) : null
        ])
      ]),
      el('div', { class: 'cell-muted', text: formatSize(f.size) }),
      el('div', { class: 'cell-muted hide-sm', text: formatDate(f.modified) }),
      el('div', { class: 'cell-actions' }, [
        whereText ? el('button', { text: 'Folder', onclick: function () { state.query = ''; $('searchInput').value = ''; navigate(f.folder); } }) : null,
        el('button', { text: 'Unduh', onclick: function () { downloadFile(f); } }),
        el('button', { class: 'del', text: 'Hapus', onclick: function () { deleteFile(f); } })
      ])
    ]);
  }

  function renderFolderView(box) {
    var folders = childFolders(state.bucket, state.path);
    var files = state.files.filter(function (f) { return f.bucket === state.bucket && f.folder === state.path; })
      .sort(function (a, b) { return a.name.localeCompare(b.name); });
    if (!folders.length && !files.length) {
      box.appendChild(el('div', { class: 'empty', text: 'Folder ini kosong. Unggah file atau buat folder baru.' }));
      return;
    }
    box.appendChild(header());
    folders.forEach(function (f) { box.appendChild(folderRow(f)); });
    files.forEach(function (f) { box.appendChild(fileRow(f)); });
  }

  function renderSearch(box) {
    var q = state.query.trim().toLowerCase();
    var fl = foldersOfBucket(state.bucket).filter(function (f) { return f.path.split('/').pop().toLowerCase().indexOf(q) >= 0; });
    var fi = filesOfBucket(state.bucket).filter(function (f) { return f.name.toLowerCase().indexOf(q) >= 0; })
      .sort(function (a, b) { return a.name.localeCompare(b.name); });
    var total = fl.length + fi.length;
    var head = el('div', { class: 'result-head', id: 'resultHead' }, [
      'Hasil pencarian "', el('b', { text: state.query.trim() }), '" di ', state.bucket, ': ',
      el('b', { text: total + ' ditemukan' })
    ]);
    box.appendChild(head);
    if (!total) {
      box.appendChild(el('div', { class: 'empty', text: 'Tidak ada file atau folder yang cocok dengan kata kunci.' }));
      return;
    }
    box.appendChild(header());
    fl.forEach(function (f) {
      var parent = f.path.indexOf('/') >= 0 ? f.path.slice(0, f.path.lastIndexOf('/')) : '';
      box.appendChild(folderRow(f, state.bucket + '/' + (parent ? parent + '/' : '')));
    });
    fi.forEach(function (f) {
      box.appendChild(fileRow(f, state.bucket + '/' + (f.folder ? f.folder + '/' : '')));
    });
  }

  /* ------------------------------------------------------------------ */
  /* Aksi                                                               */
  /* ------------------------------------------------------------------ */
  function selectBucket(name) {
    state.bucket = name; state.path = ''; state.query = '';
    $('searchInput').value = '';
    render();
  }

  function navigate(path) { state.path = path; render(); }

  var BUCKET_RE = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;

  function createBucket() {
    showModal({
      title: 'Buat bucket', message: 'Nama bucket: huruf kecil, angka, dan tanda hubung (3-63 karakter).',
      input: true, placeholder: 'contoh: bucket-akademik', okText: 'Buat',
      validate: function (v) {
        if (!BUCKET_RE.test(v)) return 'Nama tidak valid. Gunakan huruf kecil, angka, dan "-" (3-63 karakter).';
        if (state.buckets.some(function (b) { return b.id === v; })) return 'Nama bucket sudah dipakai.';
        return '';
      }
    }).then(function (name) {
      if (!name) return;
      var b = { id: name, created: Date.now() };
      return Store.put('buckets', b).then(function () {
        state.buckets.push(b);
        selectBucket(name);
        toast('Bucket "' + name + '" berhasil dibuat');
      });
    });
  }

  function deleteBucket() {
    var name = state.bucket;
    if (!name) return;
    var n = filesOfBucket(name).length;
    showModal({
      title: 'Hapus bucket', okText: 'Hapus', danger: true,
      message: 'Bucket "' + name + '" beserta ' + n + ' file dan seluruh foldernya akan dihapus permanen. Lanjutkan?'
    }).then(function (ok) {
      if (!ok) return;
      var jobs = [Store.remove('buckets', name)];
      foldersOfBucket(name).forEach(function (f) { jobs.push(Store.remove('folders', f.id)); });
      filesOfBucket(name).forEach(function (f) { jobs.push(Store.remove('files', f.id)); });
      return Promise.all(jobs).then(function () {
        state.buckets = state.buckets.filter(function (b) { return b.id !== name; });
        state.folders = state.folders.filter(function (f) { return f.bucket !== name; });
        state.files = state.files.filter(function (f) { return f.bucket !== name; });
        state.bucket = state.buckets.length ? state.buckets[0].id : null;
        state.path = ''; state.query = ''; $('searchInput').value = '';
        render();
        toast('Bucket "' + name + '" dihapus');
      });
    });
  }

  function createFolder() {
    if (!state.bucket) return;
    showModal({
      title: 'Folder baru', message: 'Folder akan dibuat di ' + state.bucket + '/' + (state.path ? state.path + '/' : ''),
      input: true, placeholder: 'contoh: Data_Mahasiswa', okText: 'Buat',
      validate: function (v) {
        if (!v) return 'Nama folder tidak boleh kosong.';
        if (/[\/\\]/.test(v)) return 'Nama folder tidak boleh mengandung "/" atau "\\".';
        if (v.length > 60) return 'Nama folder maksimal 60 karakter.';
        var path = (state.path ? state.path + '/' : '') + v;
        var dup = state.folders.some(function (f) { return f.bucket === state.bucket && f.path.toLowerCase() === path.toLowerCase(); });
        return dup ? 'Folder dengan nama itu sudah ada.' : '';
      }
    }).then(function (name) {
      if (!name) return;
      var path = (state.path ? state.path + '/' : '') + name;
      var rec = { id: state.bucket + '::' + path, bucket: state.bucket, path: path };
      return Store.put('folders', rec).then(function () {
        state.folders.push(rec);
        state.query = ''; $('searchInput').value = '';
        render();
        toast('Folder "' + name + '" dibuat');
      });
    });
  }

  function deleteFolder(f) {
    var n = countFilesIn(f.bucket, f.path);
    showModal({
      title: 'Hapus folder', okText: 'Hapus', danger: true,
      message: 'Folder "' + f.path.split('/').pop() + '" beserta ' + n + ' file di dalamnya akan dihapus. Lanjutkan?'
    }).then(function (ok) {
      if (!ok) return;
      var inside = function (p) { return p === f.path || p.indexOf(f.path + '/') === 0; };
      var jobs = [];
      state.folders.filter(function (x) { return x.bucket === f.bucket && inside(x.path); })
        .forEach(function (x) { jobs.push(Store.remove('folders', x.id)); });
      state.files.filter(function (x) { return x.bucket === f.bucket && inside(x.folder); })
        .forEach(function (x) { jobs.push(Store.remove('files', x.id)); });
      return Promise.all(jobs).then(function () {
        state.folders = state.folders.filter(function (x) { return !(x.bucket === f.bucket && inside(x.path)); });
        state.files = state.files.filter(function (x) { return !(x.bucket === f.bucket && inside(x.folder)); });
        render();
        toast('Folder dihapus');
      });
    });
  }

  function deleteFile(f) {
    showModal({ title: 'Hapus file', okText: 'Hapus', danger: true, message: 'File "' + f.name + '" akan dihapus. Lanjutkan?' })
      .then(function (ok) {
        if (!ok) return;
        return Store.remove('files', f.id).then(function () {
          state.files = state.files.filter(function (x) { return x.id !== f.id; });
          render();
          toast('File "' + f.name + '" dihapus');
        });
      });
  }

  function openFile(f) {
    var href = f.blob ? URL.createObjectURL(f.blob) : f.url;
    window.open(href, '_blank');
  }

  function downloadFile(f) {
    var href = f.blob ? URL.createObjectURL(f.blob) : f.url;
    var a = el('a', { href: href, download: f.name });
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function uploadFiles(fileList) {
    if (!state.bucket) { toast('Pilih atau buat bucket terlebih dahulu'); return; }
    var list = Array.prototype.slice.call(fileList || []);
    if (!list.length) return;
    var bucket = state.bucket, folder = state.path;
    var jobs = list.map(function (file) {
      var rec = {
        id: bucket + '::' + folder + '::' + file.name,
        bucket: bucket, folder: folder, name: file.name,
        size: file.size, type: file.type, modified: Date.now(), blob: file
      };
      return Store.put('files', rec).then(function () {
        state.files = state.files.filter(function (x) { return x.id !== rec.id; });
        state.files.push(rec);
      });
    });
    Promise.all(jobs).then(function () {
      state.query = ''; $('searchInput').value = '';
      render();
      toast(list.length + ' file diunggah ke ' + bucket + '/' + (folder ? folder + '/' : ''));
    }).catch(function () { toast('Gagal mengunggah file'); });
  }

  function resetDemo() {
    showModal({
      title: 'Reset data demo', okText: 'Reset', danger: true,
      message: 'Semua bucket, folder, dan file akan dikembalikan ke data awal. Lanjutkan?'
    }).then(function (ok) {
      if (!ok) return;
      return Store.clearAll().then(seedData).then(loadAll).then(function () {
        state.bucket = state.buckets.length ? state.buckets[0].id : null;
        state.path = ''; state.query = ''; $('searchInput').value = '';
        render();
        toast('Data dikembalikan ke kondisi awal');
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Event                                                              */
  /* ------------------------------------------------------------------ */
  function bindEvents() {
    $('btnCreateBucket').addEventListener('click', createBucket);
    $('btnDeleteBucket').addEventListener('click', deleteBucket);
    $('btnNewFolder').addEventListener('click', createFolder);
    $('btnUpload').addEventListener('click', function () { $('fileInput').click(); });
    $('btnReset').addEventListener('click', resetDemo);
    $('fileInput').addEventListener('change', function (e) {
      uploadFiles(e.target.files);
      e.target.value = '';
    });
    $('searchInput').addEventListener('input', function (e) {
      state.query = e.target.value;
      renderMain();
    });

    // Drag & drop
    var main = $('mainArea'), dz = $('dropzone'), depth = 0;
    function hasFiles(e) {
      var t = e.dataTransfer && e.dataTransfer.types;
      return t && Array.prototype.indexOf.call(t, 'Files') >= 0;
    }
    window.addEventListener('dragover', function (e) { e.preventDefault(); });
    window.addEventListener('drop', function (e) { e.preventDefault(); });
    main.addEventListener('dragenter', function (e) { if (hasFiles(e)) { depth++; main.classList.add('dragging'); } });
    main.addEventListener('dragleave', function (e) { if (hasFiles(e)) { depth = Math.max(0, depth - 1); if (!depth) main.classList.remove('dragging'); } });
    dz.addEventListener('dragover', function (e) { if (hasFiles(e)) dz.classList.add('over'); });
    dz.addEventListener('dragleave', function () { dz.classList.remove('over'); });
    main.addEventListener('drop', function (e) {
      e.preventDefault();
      depth = 0; main.classList.remove('dragging'); dz.classList.remove('over');
      if (hasFiles(e)) uploadFiles(e.dataTransfer.files);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Start                                                              */
  /* ------------------------------------------------------------------ */
  function start() {
    bindEvents();
    Store.init()
      .then(function () { return Store.get('meta', 'seeded'); })
      .then(function (seeded) { return seeded ? null : seedData(); })
      .then(loadAll)
      .then(function () {
        state.bucket = state.buckets.length ? state.buckets[0].id : null;
        render();
      })
      .catch(function (e) {
        console.error(e);
        $('listing').textContent = 'Terjadi kesalahan saat memuat data: ' + e.message;
      });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
