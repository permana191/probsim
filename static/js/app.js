// Daftar input default untuk masing-masing distribusi
var daftarInput = {
  binomial: [
    { key: "n", label: "Jumlah Percobaan (n)", val: 10, step: "1" },
    { key: "p", label: "Probabilitas Sukses (p)", val: 0.45, step: "0.01" },
    { key: "x", label: "Target Kejadian (x)", val: 4, step: "1" }
  ],
  geometrik: [
    { key: "p", label: "Probabilitas Sukses (p)", val: 0.25, step: "0.01" },
    { key: "x", label: "Percobaan ke-x", val: 4, step: "1" }
  ],
  hypergeometrik: [
    { key: "N", label: "Populasi (N)", val: 30, step: "1" },
    { key: "S", label: "Sukses di Populasi (S)", val: 12, step: "1" },
    { key: "n", label: "Jumlah Sampel (n)", val: 7, step: "1" },
    { key: "x", label: "Sukses di Sampel (x)", val: 3, step: "1" }
  ],
  poisson: [
    { key: "lambda", label: "Rata-rata (lambda)", val: 6, step: "0.1" },
    { key: "x", label: "Jumlah Kejadian (x)", val: 4, step: "1" }
  ],
  uniform: [
    { key: "a", label: "Batas Bawah (a)", val: 50, step: "1" },
    { key: "b", label: "Batas Atas (b)", val: 100, step: "1" },
    { key: "x", label: "Nilai Uji (x)", val: 75, step: "1" }
  ],
  normal: [
    { key: "mu", label: "Rata-rata (mu)", val: 75, step: "1" },
    { key: "sigma", label: "Standar Deviasi (sigma)", val: 10, step: "1" },
    { key: "x", label: "Nilai Observasi (x)", val: 85, step: "1" }
  ],
  gamma: [
    { key: "alpha", label: "Shape (alpha)", val: 3, step: "0.1" },
    { key: "beta", label: "Scale (beta)", val: 1.5, step: "0.1" },
    { key: "x", label: "Nilai Uji (x)", val: 4, step: "0.1" }
  ],
  beta: [
    { key: "alpha", label: "Alpha", val: 3, step: "0.1" },
    { key: "beta", label: "Beta", val: 2, step: "0.1" },
    { key: "x", label: "Nilai Uji (0 - 1)", val: 0.6, step: "0.05" }
  ]
};

// Palet warna: Biru dan Merah saja
var WARNA_BIRU = "#2563eb";
var WARNA_MERAH = "#dc2626";

var distribusiAktif = "binomial";
var hasilTerakhir = null;
var parameterTerakhir = {};

var chartUtama = null;
var chartCdf = null;
var chartSimulasi = null;

var timerLangkah = null;
var timerSimulasi = null;
var timerAnimasi = null;

// Menampilkan form input sesuai distribusi yang dipilih
function buatFormInput(namaDist) {
  var wadah = document.getElementById("dynamic-inputs");
  var isi = "";
  var list = daftarInput[namaDist];

  for (var i = 0; i < list.length; i++) {
    var item = list[i];
    isi += '<div class="field">';
    isi += '<label for="inp-' + item.key + '">' + item.label + '</label>';
    isi += '<input id="inp-' + item.key + '" type="number" step="' + item.step + '" value="' + item.val + '" required />';
    isi += '</div>';
  }
  wadah.innerHTML = isi;
}

// Mengambil nilai angka dari form
function ambilNilaiInput() {
  var data = {};
  var list = daftarInput[distribusiAktif];
  for (var i = 0; i < list.length; i++) {
    var key = list[i].key;
    data[key] = document.getElementById("inp-" + key).value;
  }
  return data;
}

// Memanggil backend Flask untuk menghitung
function hitungDistribusi() {
  parameterTerakhir = ambilNilaiInput();

  fetch("/api/calculate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      distribution: distribusiAktif,
      params: parameterTerakhir,
      n_sim: 1000
    })
  })
    .then(function (res) { return res.json(); })
    .then(function (data) {
      if (data.error) {
        alert("Terjadi error: " + data.error);
        return;
      }

      hasilTerakhir = data;

      document.getElementById("dist-category").textContent = data.category;
      document.getElementById("dist-title").textContent = data.title;
      document.getElementById("kpi-mean").textContent = data.mean;
      document.getElementById("kpi-var").textContent = data.variance;
      document.getElementById("kpi-std").textContent = data.std;

      // Tampilkan daftar hasil probabilitas
      var htmlProb = "";
      var kunciProb = Object.keys(data.probabilities);
      for (var i = 0; i < kunciProb.length; i++) {
        var k = kunciProb[i];
        htmlProb += '<div class="prob-item"><span>' + k + '</span><strong>' + data.probabilities[k] + '</strong></div>';
      }
      document.getElementById("prob-results").innerHTML = htmlProb;

      // Jalankan animasi visual otomatis + langkah + grafik
      jalankanAnimasiVisual(data, parameterTerakhir);
      tampilkanLangkah(data.steps);
      gambarGrafik(data.chart);
      jalankanSimulasiMonteCarlo(data.simulation);

      if (window.MathJax) {
        MathJax.typesetPromise();
      }
    })
    .catch(function (err) {
      alert("Gagal terhubung ke server: " + err);
    });
}

// Animasi visual otomatis di canvas (warna Biru dan Merah saja)
function jalankanAnimasiVisual(data, params) {
  clearInterval(timerAnimasi);

  var canvas = document.getElementById("stageCanvas");
  var ctx = canvas.getContext("2d");
  var lebar = canvas.width;
  var tinggi = canvas.height;

  var labels = data.chart.labels;
  var values = data.chart.primary;
  var maxVal = Math.max.apply(null, values);
  if (maxVal <= 0) maxVal = 0.0001;

  var targetIdx = data.chart.target_idx !== undefined
    ? data.chart.target_idx
    : Math.floor(labels.length / 2);

  // Tampilkan hasil pertama di atas canvas
  var kunciPertama = Object.keys(data.probabilities)[0] || "P(X)";
  document.getElementById("stage-formula").innerHTML =
    kunciPertama + " = <strong style='color:#f87171'>" + data.probabilities[kunciPertama] + "</strong>";

  // Siapkan titik kombinasi
  var nTitik = Math.min(8, Math.max(4, parseInt(params.n || 5)));
  var kSukses = Math.min(nTitik, Math.max(1, parseInt(params.x || 2)));
  var barisTitik = [];

  for (var r = 0; r < 6; r++) {
    var baris = [];
    for (var c = 0; c < nTitik; c++) {
      baris.push(c < kSukses ? 1 : 0);
    }
    for (var i = baris.length - 1; i > 0; i--) {
      var j = (r * 3 + i * 7) % (i + 1);
      var temp = baris[i];
      baris[i] = baris[j];
      baris[j] = temp;
    }
    barisTitik.push(baris);
  }

  var frame = 0;
  var totalFrame = 24;

  function gambarFrame() {
    ctx.clearRect(0, 0, lebar, tinggi);

    var kiri = 250;
    var kanan = lebar - 30;
    var dasarY = tinggi - 35;

    // Garis bawah
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(kiri, dasarY);
    ctx.lineTo(kanan, dasarY);
    ctx.stroke();

    // Gambar titik kombinasi di kiri (Sukses = Merah, Gagal = Biru)
    var jumlahBaris = Math.min(barisTitik.length, Math.floor((frame / 14) * barisTitik.length) + 1);
    for (var r = 0; r < jumlahBaris; r++) {
      for (var c = 0; c < barisTitik[r].length; c++) {
        ctx.beginPath();
        ctx.arc(40 + c * 24, 55 + r * 30, 8, 0, Math.PI * 2);
        ctx.fillStyle = (barisTitik[r][c] === 1) ? WARNA_MERAH : WARNA_BIRU;
        ctx.fill();
      }
    }

    // Gambar batang distribusi di kanan (Target = Merah, lainnya = Biru)
    var jumlahBatang = Math.min(labels.length, 12);
    var mulai = Math.max(0, Math.min(labels.length - jumlahBatang, targetIdx - Math.floor(jumlahBatang / 2)));
    var lebarBatang = Math.max(18, (kanan - kiri) / jumlahBatang - 12);
    var jarak = ((kanan - kiri) - lebarBatang * jumlahBatang) / (jumlahBatang + 1);

    for (var idx = 0; idx < jumlahBatang; idx++) {
      var realIdx = mulai + idx;
      var v = values[realIdx];
      var isTarget = (realIdx === targetIdx);
      var tinggiPenuh = (v / maxVal) * (dasarY - 55);
      var x = kiri + jarak + idx * (lebarBatang + jarak);

      var progres = isTarget
        ? Math.min(1, frame / 14)
        : Math.max(0, Math.min(1, (frame - 11) / 11));
      var h = tinggiPenuh * progres;

      if (h > 1) {
        ctx.fillStyle = isTarget ? WARNA_MERAH : WARNA_BIRU;
        ctx.fillRect(x, dasarY - h, lebarBatang, h);

        if (progres > 0.85) {
          ctx.fillStyle = "#ffffff";
          ctx.font = "11px Arial";
          ctx.textAlign = "center";
          ctx.fillText(Number(v).toFixed(2), x + lebarBatang / 2, dasarY - h - 6);
        }
      }

      ctx.fillStyle = isTarget ? "#f87171" : "#cbd5e1";
      ctx.font = isTarget ? "bold 12px Arial" : "11px Arial";
      ctx.textAlign = "center";
      ctx.fillText(labels[realIdx], x + lebarBatang / 2, dasarY + 18);
    }
  }

  gambarFrame();
  timerAnimasi = setInterval(function () {
    frame++;
    gambarFrame();
    if (frame >= totalFrame) {
      clearInterval(timerAnimasi);
    }
  }, 80);
}

// Menampilkan langkah perhitungan
function tampilkanLangkah(steps) {
  clearInterval(timerLangkah);
  var wadah = document.getElementById("steps-container");
  var isi = "";

  for (var i = 0; i < steps.length; i++) {
    var kelasWarna = (i % 2 === 1) ? "step-item merah" : "step-item";
    isi += '<div class="' + kelasWarna + '" id="step-' + i + '">';
    isi += '<div class="step-badge">' + (i + 1) + '</div>';
    isi += '<div class="step-text">' + steps[i] + '</div>';
    isi += '</div>';
  }
  wadah.innerHTML = isi;

  if (window.MathJax) {
    MathJax.typesetPromise();
  }

  var index = 0;
  timerLangkah = setInterval(function () {
    var el = document.getElementById("step-" + index);
    if (el) {
      el.classList.add("visible");
      // Otomatis scroll sedikit mengikuti langkah yang sedang muncul
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    index++;
    if (index >= steps.length) {
      clearInterval(timerLangkah);
    }
  }, 550);
}


// Membuat grafik PMF/PDF (Biru & Merah) dan CDF (Merah & Biru)
function gambarGrafik(chartData) {
  if (chartUtama) chartUtama.destroy();
  if (chartCdf) chartCdf.destroy();

  var paletBg = ["rgba(37, 99, 235, 0.72)", "rgba(220, 38, 38, 0.72)"];
  var paletBorder = [WARNA_BIRU, WARNA_MERAH];

  var bgUtama = chartData.type === "bar"
    ? chartData.labels.map(function (_, i) { return paletBg[i % 2]; })
    : "rgba(37, 99, 235, 0.2)";
  var borderUtama = chartData.type === "bar"
    ? chartData.labels.map(function (_, i) { return paletBorder[i % 2]; })
    : WARNA_BIRU;

  var ctx1 = document.getElementById("primaryChart").getContext("2d");
  chartUtama = new Chart(ctx1, {
    type: chartData.type,
    data: {
      labels: chartData.labels,
      datasets: [{
        label: chartData.type === "bar" ? "PMF P(X=x)" : "PDF f(x)",
        data: chartData.primary,
        backgroundColor: bgUtama,
        borderColor: borderUtama,
        borderWidth: 2,
        fill: chartData.type === "line",
        tension: 0.3
      }]
    },
    options: { responsive: true }
  });

  var ctx2 = document.getElementById("cdfChart").getContext("2d");
  chartCdf = new Chart(ctx2, {
    type: "line",
    data: {
      labels: chartData.labels,
      datasets: [{
        label: "CDF P(X <= x)",
        data: chartData.cdf,
        borderColor: WARNA_MERAH,
        backgroundColor: "rgba(220, 38, 38, 0.15)",
        pointBackgroundColor: WARNA_BIRU,
        pointBorderColor: WARNA_BIRU,
        fill: true,
        tension: 0.25
      }]
    },
    options: { responsive: true }
  });
}

// Simulasi Monte Carlo berjalan (warna bergantian Biru dan Merah)
function jalankanSimulasiMonteCarlo(samples) {
  clearInterval(timerSimulasi);
  if (chartSimulasi) chartSimulasi.destroy();

  var min = Math.min.apply(null, samples);
  var max = Math.max.apply(null, samples);
  var jumlahBin = 12;
  var lebarBin = (max - min) / jumlahBin || 1;

  var labels = [];
  var counts = [];
  var bgBins = [];
  var borderBins = [];
  var paletBg = ["rgba(37, 99, 235, 0.75)", "rgba(220, 38, 38, 0.75)"];
  var paletBorder = [WARNA_BIRU, WARNA_MERAH];

  for (var b = 0; b < jumlahBin; b++) {
    labels.push((min + b * lebarBin).toFixed(2));
    counts.push(0);
    bgBins.push(paletBg[b % 2]);
    borderBins.push(paletBorder[b % 2]);
  }

  var ctx = document.getElementById("simChart").getContext("2d");
  chartSimulasi = new Chart(ctx, {
    type: "bar",
    data: {
      labels: labels,
      datasets: [{
        label: "Frekuensi Simulasi",
        data: counts,
        backgroundColor: bgBins,
        borderColor: borderBins,
        borderWidth: 1
      }]
    },
    options: { responsive: true, animation: { duration: 150 } }
  });

  var i = 0;
  var info = document.getElementById("sim-progress");

  timerSimulasi = setInterval(function () {
    for (var j = 0; j < 50 && i < samples.length; j++, i++) {
      var posisi = Math.min(jumlahBin - 1, Math.floor((samples[i] - min) / lebarBin));
      counts[posisi]++;
    }
    chartSimulasi.update();
    info.textContent = i + " / " + samples.length + " data";

    if (i >= samples.length) {
      clearInterval(timerSimulasi);
    }
  }, 120);
}

// Meminta rangkuman dan soal studi kasus dari AI (Groq)
function mintaAnalisisAI() {
  if (!hasilTerakhir) return;

  var out = document.getElementById("ai-output");
  out.textContent = "Sedang memproses dengan AI...";

  fetch("/api/ai-analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title: hasilTerakhir.title,
      probabilities: hasilTerakhir.probabilities,
      mean: hasilTerakhir.mean,
      std: hasilTerakhir.std,
      params: parameterTerakhir
    })
  })
    .then(function (res) { return res.json(); })
    .then(function (data) {
      out.textContent = data.analysis || "Tidak ada hasil dari AI.";
    })
    .catch(function (err) {
      out.textContent = "Gagal memanggil AI: " + err;
    });
}

// Event klik tombol menu distribusi
var tombolMenu = document.querySelectorAll(".nav-btn");
for (var m = 0; m < tombolMenu.length; m++) {
  tombolMenu[m].addEventListener("click", function () {
    for (var n = 0; n < tombolMenu.length; n++) {
      tombolMenu[n].classList.remove("active");
    }
    this.classList.add("active");
    distribusiAktif = this.getAttribute("data-dist");
    buatFormInput(distribusiAktif);
    hitungDistribusi();
  });
}

// Event form dan tombol lainnya
document.getElementById("calc-form").addEventListener("submit", function (e) {
  e.preventDefault();
  hitungDistribusi();
});

document.getElementById("btn-ai").addEventListener("click", mintaAnalisisAI);

document.getElementById("btn-play").addEventListener("click", function () {
  if (hasilTerakhir) tampilkanLangkah(hasilTerakhir.steps);
});

document.getElementById("btn-reset").addEventListener("click", function () {
  if (hasilTerakhir) jalankanSimulasiMonteCarlo(hasilTerakhir.simulation);
});

// Jalankan pertama kali saat halaman dibuka
buatFormInput(distribusiAktif);
hitungDistribusi();
