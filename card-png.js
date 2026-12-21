// Lukis kad yang dipaparkan pada kanvas supaya PNG mengekalkan susun aturnya.
window.simpanKadPNG = async function(card, filename) {
  await Promise.all([...card.querySelectorAll('img')].map(img => img.decode()));
  const box = card.getBoundingClientRect();
  if (!box.width || !box.height) throw new Error('Kad belum dipaparkan.');
  const scale = Math.max(3, 1200 / box.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(box.width * scale);
  canvas.height = Math.ceil(box.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  const rect = el => {
    const r = el.getBoundingClientRect();
    return {x:r.left-box.left, y:r.top-box.top, w:r.width, h:r.height};
  };
  function round(x,y,w,h,r) {
    ctx.beginPath(); ctx.roundRect(x,y,w,h,r);
  }
  const style = getComputedStyle(card);
  const tier = style.getPropertyValue('--tier').trim() || '#c99958';
  const bg = ctx.createRadialGradient(box.width*.45,box.height*.25,0,box.width*.45,box.height*.25,box.height*.9);
  bg.addColorStop(0,'#fff4d7'); bg.addColorStop(.8,'#edd29b'); bg.addColorStop(1,'#c99958');
  round(1.5,1.5,box.width-3,box.height-3,13);
  ctx.fillStyle = bg; ctx.fill(); ctx.strokeStyle = tier; ctx.lineWidth = 3; ctx.stroke();
  round(6,6,box.width-12,box.height-12,8);
  ctx.strokeStyle = '#ae772f'; ctx.lineWidth = 1; ctx.stroke();
  const field = rect(card.querySelector('.field-label'));
  const wine = ctx.createLinearGradient(field.x,0,field.x+field.w,0);
  wine.addColorStop(0,'#42172d'); wine.addColorStop(.5,'#6b2637'); wine.addColorStop(1,'#42172d');
  round(field.x,field.y,field.w,field.h,4); ctx.fillStyle = wine; ctx.fill();
  const foot = rect(card.querySelector('.card-footer'));
  ctx.beginPath(); ctx.moveTo(foot.x,foot.y+.5); ctx.lineTo(foot.x+foot.w,foot.y+.5);
  ctx.strokeStyle = '#a67a43'; ctx.stroke();
  for (const img of card.querySelectorAll('img')) {
    const r = rect(img), cover = img.classList.contains('art');
    const ratio = cover ? Math.max(r.w/img.naturalWidth,r.h/img.naturalHeight) : Math.min(r.w/img.naturalWidth,r.h/img.naturalHeight);
    const w = img.naturalWidth*ratio, h = img.naturalHeight*ratio;
    ctx.save();
    if (cover) { round(r.x,r.y,r.w,r.h,6); ctx.clip(); }
    ctx.drawImage(img,r.x+(r.w-w)/2,r.y+(r.h-h)/2,w,h);
    ctx.restore();
  }
  const walker = document.createTreeWalker(card,NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walker.nextNode()) {
    const node = walker.currentNode, parent = node.parentElement;
    if (!node.textContent.trim() || !parent) continue;
    const css = getComputedStyle(parent);
    ctx.font = css.fontStyle+' '+css.fontWeight+' '+css.fontSize+' '+css.fontFamily;
    ctx.fillStyle = css.color; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    let line = null;
    function drawLine() {
      if (!line) return;
      const m = ctx.measureText(line.text);
      const y = line.y + line.h/2 + (m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2;
      ctx.fillText(line.text,line.x-box.left,y-box.top);
    }
    for (let i=0; i<node.length; i++) {
      range.setStart(node,i); range.setEnd(node,i+1);
      const r = range.getBoundingClientRect();
      if (!r.width) continue;
      if (!line || Math.abs(r.top-line.y)>1) {
        drawLine(); line = {x:r.left,y:r.top,h:r.height,text:''};
      }
      line.text += node.textContent[i];
    }
    drawLine();
  }
  const blob = await new Promise(resolve => canvas.toBlob(resolve,'image/png'));
  if (!blob) throw new Error('PNG tidak dapat dijana.');
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url),60000);
};
