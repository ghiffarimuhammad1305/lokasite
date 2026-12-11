(() => {
  "use strict";

  const CONFIG = Object.assign(
    {
      mode: "api",
      apiUrl: "/api/traktir",
      donateUrl: "https://saweria.co/username-anda",
      qrisImage: "qris.png"
    },
    typeof window !== "undefined" && window.TK_CONFIG ? window.TK_CONFIG : {}
  );

  const MIN_AMOUNT = 1000;
  const MAX_AMOUNT = 10000000;
  const DEFAULT_AMOUNT = 25000;
  const fmtRibuan = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

  function formatAngkaIndonesia(num) {
    if (!num || Number.isNaN(num)) return "";
    return fmtRibuan.format(num);
  }

  function ambilAngkaBersih(teks) {
    const digit = String(teks || "").replace(/\D+/g, "");
    if (!digit) return 0;
    return Number.parseInt(digit, 10);
  }

  document.addEventListener("DOMContentLoaded", () => {
    const openBtn = document.getElementById("tk-open-btn");
    const overlay = document.getElementById("tk-overlay");
    const modal = document.getElementById("tk-modal");
    const closeBtn = document.getElementById("tk-close-btn");
    const presetBtns = Array.from(document.querySelectorAll(".tk-preset-btn"));
    const customInput = document.getElementById("tk-custom-amount");
    const errorEl = document.getElementById("tk-error");
    const submitBtn = document.getElementById("tk-submit-btn");
    const qrisBox = document.getElementById("tk-qris-box");
    const qrisImg = document.getElementById("tk-qris-img");
    const qrisGuide = document.getElementById("tk-qris-guide");
    const form = document.getElementById("tk-form");

    if (!openBtn || !overlay || !modal || !customInput || !submitBtn || !form) return;

    let nominalAktif = DEFAULT_AMOUNT;
    let sedangMemuat = false;

    function tampilkanError(pesan) {
      if (!pesan) {
        errorEl.textContent = "";
        errorEl.hidden = true;
        customInput.setAttribute("aria-invalid", "false");
        return;
      }
      errorEl.textContent = pesan;
      errorEl.hidden = false;
      customInput.setAttribute("aria-invalid", "true");
    }

    function validasiNominal(nilai) {
      if (!nilai || nilai < MIN_AMOUNT) {
        return "Minimal traktiran Rp1.000.";
      }
      if (nilai > MAX_AMOUNT) {
        return "Maksimal per transaksi QRIS Rp10.000.000.";
      }
      return "";
    }

    function sinkronkanPreset(nilai) {
      presetBtns.forEach((btn) => {
        const nilaiPreset = Number.parseInt(btn.getAttribute("data-amount") || "0", 10);
        const cocok = nilaiPreset === nilai;
        btn.classList.toggle("is-active", cocok);
        btn.setAttribute("aria-pressed", String(cocok));
      });
    }

    function setNominal(nilai, perbaruiInput = true) {
      nominalAktif = nilai;
      if (perbaruiInput) {
        customInput.value = nilai > 0 ? formatAngkaIndonesia(nilai) : "";
      }
      sinkronkanPreset(nilai);
      qrisBox.hidden = true;
      const pesanError = validasiNominal(nilai);
      tampilkanError(pesanError);
    }

    function bukaModal() {
      overlay.hidden = false;
      openBtn.setAttribute("aria-expanded", "true");
      document.body.style.overflow = "hidden";
      if (!customInput.value) {
        setNominal(DEFAULT_AMOUNT, true);
      }
      closeBtn.focus();
    }

    function tutupModal() {
      if (overlay.hidden) return;
      overlay.hidden = true;
      openBtn.setAttribute("aria-expanded", "false");
      document.body.style.overflow = "";
      openBtn.focus();
    }

    setNominal(DEFAULT_AMOUNT, true);

    openBtn.addEventListener("click", bukaModal);
    closeBtn.addEventListener("click", tutupModal);

    overlay.addEventListener("click", (ev) => {
      if (ev.target === overlay) {
        tutupModal();
      }
    });

    document.addEventListener("keydown", (ev) => {
      if (overlay.hidden) return;
      if (ev.key === "Escape") {
        ev.preventDefault();
        tutupModal();
        return;
      }
      if (ev.key === "Tab") {
        const fokusEl = Array.from(
          modal.querySelectorAll(
            'button:not(:disabled):not([hidden]), input:not(:disabled), a[href]:not([hidden])'
          )
        );
        if (fokusEl.length === 0) return;
        const pertama = fokusEl[0];
        const terakhir = fokusEl[fokusEl.length - 1];
        if (ev.shiftKey && document.activeElement === pertama) {
          ev.preventDefault();
          terakhir.focus();
        } else if (!ev.shiftKey && document.activeElement === terakhir) {
          ev.preventDefault();
          pertama.focus();
        }
      }
    });

    presetBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const nilai = Number.parseInt(btn.getAttribute("data-amount") || "0", 10);
        setNominal(nilai, true);
      });
    });

    customInput.addEventListener("input", () => {
      const angka = ambilAngkaBersih(customInput.value);
      customInput.value = angka > 0 ? formatAngkaIndonesia(angka) : "";
      nominalAktif = angka;
      sinkronkanPreset(angka);
      qrisBox.hidden = true;
      tampilkanError(validasiNominal(angka));
    });

    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (sedangMemuat) return;

      const pesanValidasi = validasiNominal(nominalAktif);
      if (pesanValidasi) {
        tampilkanError(pesanValidasi);
        customInput.focus();
        return;
      }

      tampilkanError("");

      if (CONFIG.mode === "link") {
        window.open(CONFIG.donateUrl, "_blank", "noopener,noreferrer");
        return;
      }

      if (CONFIG.mode === "qris_statis") {
        qrisImg.src = CONFIG.qrisImage;
        qrisGuide.textContent = `Pindai kode QRIS di atas lalu masukkan nominal Rp${formatAngkaIndonesia(nominalAktif)} melalui aplikasi bank atau e-wallet Anda.`;
        qrisBox.hidden = false;
        return;
      }

      if (CONFIG.mode === "api") {
        sedangMemuat = true;
        submitBtn.disabled = true;
        const teksAwal = submitBtn.textContent;
        submitBtn.textContent = "Membuat tautan QRIS\u2026";

        try {
          const endpoint = CONFIG.apiUrl || CONFIG.apiEndpoint || "/api/traktir";
          const resp = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ amount: nominalAktif })
          });

          let payload = null;
          try {
            payload = await resp.json();
          } catch (_) {
            payload = null;
          }

          if (!resp.ok || !payload || typeof payload.payment_link_url !== "string" || !payload.payment_link_url) {
            throw new Error(
              (payload && payload.error) ||
                "Maaf, tautan pembayaran QRIS belum dapat dibuat saat ini. Silakan coba beberapa saat lagi."
            );
          }

          window.location.assign(payload.payment_link_url);
        } catch (err) {
          tampilkanError(
            err && err.message
              ? err.message
              : "Gagal menghubungi layanan pembayaran QRIS. Periksa koneksi Anda lalu coba kembali."
          );
        } finally {
          sedangMemuat = false;
          submitBtn.disabled = false;
          submitBtn.textContent = teksAwal;
        }
      }
    });
  });
})();
