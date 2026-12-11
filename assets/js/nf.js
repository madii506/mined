/* MINED 404: an empty block that keeps waiting for its rows. */
(function () {
  var M = window.MINED, cv = M.$('#nfc'); if (!cv) return;
  var empty = []; for (var r = 0; r < 21; r++) { empty.push([]); for (var c = 0; c < 21; c++) empty[r].push(null); }
  M.loop(cv, function (t) {
    var f = M.fit(cv), x = f.ctx; x.clearRect(0, 0, f.w, f.h);
    var tiles = empty.map(function (row, r) { return row.map(function (v, c) { return (r * 7 + c * 3 + Math.floor(t / 400)) % 29 === 0 ? 0 : null; }); });
    M.drawCube(x, f.w * 0.46, f.h * 0.52, f.w * 0.62, tiles, { alpha: 0.9 + Math.sin(t / 600) * 0.1 });
  });
})();
