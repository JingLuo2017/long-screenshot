(function(root) {
 'use strict';
 const get = id => document.getElementById(id);

 function preview(video) {
  const canvas = get('recording-preview');
  const scale = Math.min(1, 420 / video.videoWidth, 800 / video.videoHeight);
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  canvas.hidden = false;
 }

 function reset() {
  const canvas = get('recording-preview');
  canvas.hidden = true;
  canvas.width = canvas.height = 0;
  get('panel-1').classList.remove('has-file');
  get('choose-label').textContent = '选择录屏';
  get('file-name').textContent = '';
  get('drop-area').querySelector('.file-display').hidden = true;
  get('size-value').textContent = get('wm-size').value;
  get('opacity-value').textContent = get('wm-opacity').value + '%';
 }

 function mount() {
  const file = get('file'), area = get('drop-area');
  file.addEventListener('change', () => {
   reset();
   if (!file.files.length) return;
   get('panel-1').classList.add('has-file');
   get('choose-label').textContent = '重新选择';
   get('file-name').textContent = file.files[0].name;
   area.querySelector('.file-display').hidden = false;
  });
  file.addEventListener('click', () => {
   if (get('recording-status').dataset.kind === 'error') reset();
  });
  for (const event of ['dragenter', 'dragover']) {
   area.addEventListener(event, e => {
    if (file.disabled) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    area.classList.add('dragging');
   });
  }
  area.addEventListener('dragleave', e => {
   if (!area.contains(e.relatedTarget)) area.classList.remove('dragging');
  });
  area.addEventListener('drop', e => {
   e.preventDefault();
   area.classList.remove('dragging');
   if (file.disabled) return;
   const incoming = e.dataTransfer.files;
   if (incoming.length !== 1 || !(/^video\//.test(incoming[0].type) || /\.(mp4|mov|m4v|webm)$/i.test(incoming[0].name))) {
    get('quick-status').textContent = '请一次拖入一个视频文件。';
    return;
   }
   file.files = incoming;
   file.dispatchEvent(new Event('change', {bubbles:true}));
  });
  for (const event of ['input', 'change']) {
   get('wm-size').addEventListener(event, e => { get('size-value').textContent = e.target.value; });
   get('wm-opacity').addEventListener(event, e => { get('opacity-value').textContent = e.target.value + '%'; });
  }
 }
 root.ScrollshotStudio = {mount, preview, reset};
})(globalThis);
