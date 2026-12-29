// Draws the satsang QR code as a picture to share or print.
import qrcode from './vendor/qrcode.mjs';
export async function poster(link, passcode) {
  const qr = qrcode(0, 'M'); qr.addData(link); qr.make();
  const n = qr.getModuleCount(), c = document.createElement('canvas'), W = 1080, g = c.getContext('2d');
  const cell = Math.floor(860 / n), size = cell * n, left = Math.round((W - size) / 2), top = 270;
  c.width = W; c.height = top + size + 250;
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, c.height);
  g.fillStyle = '#9c1237'; g.fillRect(0, 0, W, 180);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'bold 76px "Mukta Malar", sans-serif'; g.fillText('Kirtan Search', W / 2, 96);
  g.fillStyle = '#000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) g.fillRect(left + x * cell, top + y * cell, cell, cell);
  g.fillStyle = '#2a1218'; g.font = 'bold 44px "Mukta Malar", sans-serif';
  g.fillText('Scan with your phone’s camera', W / 2, top + size + 90);
  g.font = '40px "Mukta Malar", sans-serif'; g.fillText('or open ' + link.replace(/^https?:\/\//, '').replace(/\/?#.*/, ''), W / 2, top + size + 152);
  if (passcode.length < 20) g.fillText('and type the passcode ' + passcode, W / 2, top + size + 204);
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('no picture')), 'image/png'));
}
