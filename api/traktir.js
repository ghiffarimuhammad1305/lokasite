const crypto = require("crypto");

const DEFAULT_SUMOPOD_URL = "https://api-pay-sandbox.sumopod.com/api/v1/payments";
const MIN_AMOUNT = 1000;
const MAX_AMOUNT = 10000000;

function buatOrderId() {
  const acak = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `KOPI-${Date.now()}-${acak}`;
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Metode tidak diizinkan. Gunakan POST." });
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch (_) {
      return res.status(400).json({ error: "Format JSON permintaan tidak sah." });
    }
  }

  const amount = body && typeof body === "object" ? body.amount : undefined;
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount < MIN_AMOUNT || amount > MAX_AMOUNT) {
    return res.status(400).json({
      error: "Nominal traktiran harus berupa bilangan bulat antara Rp1.000 sampai Rp10.000.000."
    });
  }

  const apiKey = process.env.SUMOPOD_API_KEY;
  const apiUrl = process.env.SUMOPOD_API_URL || DEFAULT_SUMOPOD_URL;

  if (!apiKey) {
    return res.status(503).json({
      error: "Layanan pembayaran QRIS sedang belum dikonfigurasi."
    });
  }

  try {
    const upstreamResp = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Api-Key": apiKey
      },
      body: JSON.stringify({
        order_id: buatOrderId(),
        amount,
        currency: "IDR",
        payment_method_type_code: "QRIS"
      })
    });

    if (!upstreamResp.ok) {
      return res.status(502).json({
        error: "Gagal membuat kode pembayaran QRIS. Silakan coba beberapa saat lagi."
      });
    }

    const data = await upstreamResp.json();
    const paymentLinkUrl =
      (data && typeof data.payment_link_url === "string" && data.payment_link_url) ||
      (data && data.data && typeof data.data.payment_link_url === "string" && data.data.payment_link_url) ||
      "";
    const paymentCode =
      (data && typeof data.payment_code === "string" && data.payment_code) ||
      (data && data.data && typeof data.data.payment_code === "string" && data.data.payment_code) ||
      "";

    if (!paymentLinkUrl) {
      return res.status(502).json({
        error: "Respons layanan pembayaran tidak memuat tautan QRIS."
      });
    }

    return res.status(200).json({
      payment_link_url: paymentLinkUrl,
      payment_code: paymentCode
    });
  } catch (_) {
    return res.status(502).json({
      error: "Tidak dapat terhubung ke gerbang pembayaran QRIS saat ini."
    });
  }
};
