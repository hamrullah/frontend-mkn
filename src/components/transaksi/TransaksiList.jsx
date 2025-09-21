import React, { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";

const API_BASE = "http://localhost/backend-mkn/Api_v1";
const RESOURCE = "Login";
const ORDER_CREATE_ENDPOINT = "createOrder"; // ganti ke "CreateOrder" jika backend kapital

const OrdersPage = () => {
  // ===== List Orders =====
  const [rows, setRows] = useState([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [success, setSuccess] = useState("");

  // ===== Create Order (Modal) =====
  const [openCreate, setOpenCreate] = useState(false);
  const [barangOptions, setBarangOptions] = useState([]);
  const [userOptions, setUserOptions] = useState([]);
  const [saving, setSaving] = useState(false);

  // Form state
  const today = new Date();
  const defaultDate = new Date(today.getTime() - today.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
  const [tanggal, setTanggal] = useState(defaultDate); // opsional
  const [customer, setCustomer] = useState(""); // opsional
  const [userId, setUserId] = useState(""); // dari dropdown User
  const [statusOrder, setStatusOrder] = useState("pending");

  // Item picker
  const [selectedBarangId, setSelectedBarangId] = useState("");
  const [qtyPick, setQtyPick] = useState("");
  const [items, setItems] = useState([]); // {barang_id, code_barang, nama_barang, harga, qty}

  // INVENTORY map (barang_id -> sisa_stok) untuk safety stock
  const [invMap, setInvMap] = useState({});

  // ===== Detail Order (Modal) =====
  const [openDetail, setOpenDetail] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailErr, setDetailErr] = useState("");
  const [detailHeader, setDetailHeader] = useState(null);
  const [detailItems, setDetailItems] = useState([]);
  const [detailCustomer, setDetailCustomer] = useState(""); // fallback dari list
  const detailRef = useRef(null); // untuk print area detail

  // Auth
  const token = localStorage.getItem("token") || "YOUR_ACCESS_TOKEN";
  const authHeaders = { Authorization: `${token}`, "Content-Type": "application/json" };

  // Helpers umum
  const normalize = (data) =>
    Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];

  const toRupiah = (n) =>
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      minimumFractionDigits: 0,
    }).format(Number(n || 0));

  const fmtTanggal = (s) => {
    if (!s) return "—";
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const [y, m, d] = s.split("-").map(Number);
      return new Date(y, m - 1, d).toLocaleDateString("id-ID");
    }
    const d = new Date(s);
    return isNaN(d) ? s : d.toLocaleDateString("id-ID");
  };

  const renderStatusTag = (v) => {
    if (Number(v) === 1 || String(v).toLowerCase() === "selesai")
      return <span className="tag is-success is-light">Selesai</span>;
    if (Number(v) === 0 || String(v).toLowerCase() === "pending")
      return <span className="tag is-warning is-light">Pending</span>;
    return <span className="tag is-light">—</span>;
  };

  const statusText = (v) => {
    if (Number(v) === 1) return "selesai";
    if (Number(v) === 0) return "pending";
    return String(v ?? "");
  };

  // ===== Safety Stock Helpers =====
  // sisa stok saat ini (Infinity = tidak ada data; dianggap aman)
  const getSisa = (id) =>
    invMap.hasOwnProperty(Number(id)) ? Number(invMap[Number(id)]) : Infinity;

  // maksimal KUANTITAS TOTAL yang boleh dipesan untuk barang tsb agar sisa >= 10  ==>  qty_total <= (sisa - 10)
  const maxAllowedAbs = (id) => Math.max(0, getSisa(id) - 10);

  // maksimal KUANTITAS TAMBAHAN yang boleh ditambahkan sekarang (memperhitungkan qty yang sudah di keranjang)
  const maxAllowedToAdd = (id, currentCartQty = 0) =>
    Math.max(0, maxAllowedAbs(id) - Number(currentCartQty));

  // ===== Fetch Orders =====
  const fetchOrders = async () => {
    setLoading(true);
    setErr("");
    setSuccess("");
    try {
      const { data } = await axios.post(
        `${API_BASE}/${RESOURCE}/listOrder`,
        { limit: 10, offset: 0 },
        { headers: authHeaders }
      );
      setRows(normalize(data));
    } catch (e) {
      console.error(e);
      setErr("Gagal mengambil data order");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return rows.filter((x) =>
      [x.code_trx, x.name, x.tanggal, x.total_harga, x.status]
        .map((v) => (v == null ? "" : String(v)))
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [rows, query]);

  const totals = useMemo(
    () =>
      filtered.reduce(
        (acc, r) => ({
          omzet: acc.omzet + Number(r.total_harga || 0),
          count: acc.count + 1,
        }),
        { omzet: 0, count: 0 }
      ),
    [filtered]
  );

  // ===== Create Modal logic =====
  const openCreateModal = async () => {
    setOpenCreate(true);
    setErr("");
    setSuccess("");
    setTanggal(defaultDate);
    setCustomer("");
    setUserId("");
    setStatusOrder("pending");
    setSelectedBarangId("");
    setQtyPick("");
    setItems([]);
    setInvMap({});

    try {
      const [barangRes, userRes, invRes] = await Promise.all([
        axios.post(
          `${API_BASE}/${RESOURCE}/listBarang`,
          { limit: 1000, offset: 0 },
          { headers: authHeaders }
        ),
        axios.get(`${API_BASE}/${RESOURCE}/listUser`, { headers: authHeaders }),
        axios.post(
          `${API_BASE}/${RESOURCE}/listInventory`,
          { limit: 1000, offset: 0 },
          { headers: authHeaders }
        ),
      ]);

      setBarangOptions(normalize(barangRes.data));
      const users = normalize(userRes.data).filter((u) => u.status === 1);
      setUserOptions(users);

      // build map barang_id -> sisa_stok
      const invRows = normalize(invRes.data); // [{barang_id, sisa_stok, ...}]
      const map = {};
      invRows.forEach((r) => {
        map[Number(r.barang_id)] = Number(r.sisa_stok || 0);
      });
      setInvMap(map);
    } catch (e) {
      console.error(e);
      setErr("Gagal memuat daftar barang / user / inventory.");
    }
  };

  const subtotal = (harga, q) => Number(harga || 0) * Number(q || 0);
  const total = useMemo(
    () => items.reduce((acc, it) => acc + subtotal(it.harga, it.qty), 0),
    [items]
  );

  const addItem = () => {
    const n = Number(qtyPick);
    if (!selectedBarangId) return alert("Pilih barang dulu.");
    if (!Number.isInteger(n) || n <= 0) return alert("Qty harus bilangan bulat > 0.");

    const barang = barangOptions.find((b) => Number(b.id) === Number(selectedBarangId));
    if (!barang) return alert("Barang tidak ditemukan.");

    const existing = items.find((it) => Number(it.barang_id) === Number(barang.id));
    const currentInCart = Number(existing?.qty || 0);

    const canAdd = maxAllowedToAdd(barang.id, currentInCart); // sisa ruang vs safety stock
    if (canAdd === 0) {
      return alert(`Stok "${barang.nama_barang}" tidak bisa ditambah. Minimal sisa 10.`);
    }
    if (n > canAdd) {
      return alert(`Maksimal qty yang bisa ditambahkan: ${canAdd}`);
    }

    setItems((prev) => {
      if (existing) {
        return prev.map((p) =>
          Number(p.barang_id) === Number(barang.id) ? { ...p, qty: p.qty + n } : p
        );
      }
      return [
        ...prev,
        {
          barang_id: barang.id,
          code_barang: barang.code_barang,
          nama_barang: barang.nama_barang,
          harga: Number(barang.harga || 0),
          qty: n,
        },
      ];
    });

    setSelectedBarangId("");
    setQtyPick("");
  };

  const removeItem = (barang_id) =>
    setItems((prev) => prev.filter((x) => Number(x.barang_id) !== Number(barang_id)));

  const changeQty = (barang_id, newQty) => {
    const n = Number(newQty);
    if (!Number.isInteger(n) || n <= 0) return;

    const maxAbs = maxAllowedAbs(barang_id);
    if (n > maxAbs) {
      alert(`Qty melebihi batas. Maksimal qty yang diizinkan: ${maxAbs}`);
      setItems((prev) =>
        prev.map((x) =>
          Number(x.barang_id) === Number(barang_id) ? { ...x, qty: maxAbs } : x
        )
      );
      return;
    }

    setItems((prev) =>
      prev.map((x) => (Number(x.barang_id) === Number(barang_id) ? { ...x, qty: n } : x))
    );
  };

  const changeHarga = (barang_id, newHarga) => {
    const n = Number(newHarga);
    if (Number.isNaN(n) || n < 0) return;
    setItems((prev) =>
      prev.map((x) => (Number(x.barang_id) === Number(barang_id) ? { ...x, harga: n } : x))
    );
  };

  const submitOrder = async () => {
    if (!items.length) return alert("Tambahkan minimal 1 item.");
    const uid = Number(userId);
    if (!Number.isInteger(uid) || uid <= 0) return alert("Pilih User yang valid.");
    if (!statusOrder) return alert("Pilih status order.");

    // Validasi safety stock: qty total per barang tidak boleh > maxAllowedAbs
    const violations = items
      .map((it) => {
        const maxAbs = maxAllowedAbs(it.barang_id);
        return it.qty > maxAbs ? { ...it, maxAbs } : null;
      })
      .filter(Boolean);

    if (violations.length) {
      const msg = violations
        .map(
          (v) =>
            `- ${v.code_barang} · ${v.nama_barang}: qty=${v.qty} > max=${v.maxAbs} (sisa=${getSisa(
              v.barang_id
            )})`
        )
        .join("\n");
      return alert(`Order melanggar safety stock (min sisa 10):\n${msg}`);
    }

    setSaving(true);
    setErr("");
    setSuccess("");
    try {
      const payload = {
        user_id: uid,
        total_harga: total,
        status: statusOrder, // "pending" / "selesai"
        detail: items.map((it) => ({
          barang_id: Number(it.barang_id),
          qty: Number(it.qty),
          harga: Number(it.harga),
        })),
        // jika backend menerima:
        // tanggal,
        // name: customer || undefined,
      };

      await axios.post(`${API_BASE}/${RESOURCE}/${ORDER_CREATE_ENDPOINT}`, payload, {
        headers: authHeaders,
      });

      setOpenCreate(false);
      setSuccess("Order berhasil dibuat.");
      fetchOrders();
    } catch (e) {
      console.error(e);
      setErr("Gagal membuat order.");
    } finally {
      setSaving(false);
    }
  };

  // ===== Detail Modal logic =====
  const openDetailModal = async (row) => {
    setOpenDetail(true);
    setDetailLoading(true);
    setDetailErr("");
    setDetailHeader(null);
    setDetailItems([]);
    setDetailCustomer(row?.name || "");

    try {
      const { data } = await axios.post(
        `${API_BASE}/${RESOURCE}/detailOrder`,
        { id: row.id },
        { headers: authHeaders }
      );
      const payload = data?.data || {};
      const header = payload?.data || null;
      const items = Array.isArray(payload?.detail) ? payload.detail : [];
      setDetailHeader(header);
      setDetailItems(items);
    } catch (e) {
      console.error(e);
      setDetailErr("Gagal memuat detail order.");
    } finally {
      setDetailLoading(false);
    }
  };

  const detailTotals = useMemo(() => {
    return detailItems.reduce(
      (acc, it) => {
        const qty = Number(it.qty || 0);
        const harga = Number(it.harga || 0);
        acc.qty += qty;
        acc.total += qty * harga;
        return acc;
      },
      { qty: 0, total: 0 }
    );
  }, [detailItems]);

  // ===== Export CSV (List & Detail) =====
  const csvEscape = (v) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const downloadCSV = (filename, rowsArr, columns) => {
    const header = columns.map((c) => csvEscape(c.label)).join(",");
    const lines = rowsArr.map((r) =>
      columns
        .map((c) => {
          const raw = typeof c.value === "function" ? c.value(r) : r[c.key];
          return csvEscape(raw);
        })
        .join(",")
    );
    const csv = [header, ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportOrdersCSV = () => {
    if (!filtered.length) return;
    const cols = [
      { label: "Kode Transaksi", key: "code_trx" },
      { label: "Tanggal", value: (r) => fmtTanggal(r.tanggal) },
      { label: "Customer", key: "name" },
      { label: "Total Harga", key: "total_harga" },
      { label: "Status", value: (r) => statusText(r.status) },
    ];
    downloadCSV(`orders_${Date.now()}.csv`, filtered, cols);
  };

  const exportDetailCSV = () => {
    if (!detailItems.length) return;
    const cols = [
      { label: "Kode", key: "code_barang" },
      { label: "Nama Barang", key: "nama_barang" },
      { label: "SKU", key: "sku" },
      { label: "Qty", key: "qty" },
      { label: "Harga", key: "harga" },
      {
        label: "Subtotal",
        value: (r) => Number(r.qty || 0) * Number(r.harga || 0),
      },
    ];
    downloadCSV(
      `order_${detailHeader?.code_trx || detailHeader?.id || "detail"}_${Date.now()}.csv`,
      detailItems,
      cols
    );
  };

  // ===== Print Detail =====
  const printDetail = () => {
    if (!detailRef.current) return;
    const win = window.open("", "PRINT", "width=900,height=650");
    if (!win) return; // popup blocker
    const html = `
      <html>
        <head>
          <title>Order Detail</title>
          <style>
            body { font-family: Arial, sans-serif; }
            h2 { margin: 0 0 8px 0; }
            .meta { margin-bottom: 12px; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #ddd; padding: 8px; }
            th { background: #f5f5f5; text-align: left; }
            tfoot th { background: #fafafa; }
            .right { text-align: right; }
            .muted { color: #666; font-size: 12px; }
          </style>
        </head>
        <body>
          ${detailRef.current.innerHTML}
          <p class="muted">Dicetak: ${new Date().toLocaleString("id-ID")}</p>
          <script>window.focus(); window.print();</script>
        </body>
      </html>`;
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  // Bantuan teks untuk Qty tambahan yang bisa ditambahkan saat ini
  const selectedCanAddInfo = useMemo(() => {
    if (!selectedBarangId) return null;
    const barang = barangOptions.find((b) => Number(b.id) === Number(selectedBarangId));
    if (!barang) return null;
    const existing = items.find((it) => Number(it.barang_id) === Number(barang.id));
    const currentInCart = Number(existing?.qty || 0);
    const sisa = getSisa(barang.id);
    const maxAbs = maxAllowedAbs(barang.id);
    const canAdd = maxAllowedToAdd(barang.id, currentInCart);
    return { sisa, maxAbs, canAdd, nama: barang.nama_barang };
  }, [selectedBarangId, barangOptions, items, invMap]);

  return (
    <section className="section">
      <div className="container">
        {/* Header + Toolbar */}
        <nav className="level">
          <div className="level-left">
            <div>
              <h1 className="title">Orders</h1>
              <p className="subtitle is-6">List, Create & Detail Order</p>
            </div>
          </div>
          <div className="level-right">
            <div className="field has-addons">
              <p className="control is-expanded">
                <input
                  className="input"
                  type="text"
                  placeholder="Cari (kode transaksi / customer / tanggal)..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </p>
              <p className="control">
                <button className="button" onClick={fetchOrders}>Refresh</button>
              </p>
              <p className="control">
                <button className="button is-link" onClick={exportOrdersCSV} disabled={!filtered.length}>
                  Export CSV
                </button>
              </p>
              <p className="control">
                <button className="button is-primary" onClick={openCreateModal}>
                  + Create Order
                </button>
              </p>
            </div>
          </div>
        </nav>

        {/* Alerts / Loader */}
        {err && <div className="notification is-danger is-light">{err}</div>}
        {success && <div className="notification is-success is-light">{success}</div>}
        {loading && (
          <progress className="progress is-small is-primary" max="100">
            Loading…
          </progress>
        )}

        {/* List Orders */}
        <div className="card">
          <div className="card-content">
            <div className="table-container">
              <table className="table is-fullwidth is-striped is-hoverable">
                <thead>
                  <tr>
                    <th style={{ width: 64 }}>No</th>
                    <th>Kode Transaksi</th>
                    <th>Tanggal</th>
                    <th>Customer</th>
                    <th className="has-text-right">Total Harga</th>
                    <th>Status</th>
                    <th style={{ width: 140 }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length ? (
                    filtered.map((item, idx) => (
                      <tr key={item.id}>
                        <td>{idx + 1}</td>
                        <td className="has-text-weight-medium">{item.code_trx}</td>
                        <td>{fmtTanggal(item.tanggal)}</td>
                        <td>{item.name || "—"}</td>
                        <td className="has-text-right">{toRupiah(item.total_harga)}</td>
                        <td>{renderStatusTag(item.status)}</td>
                        <td>
                          <div className="buttons are-small">
                            <button
                              className="button is-info is-light"
                              onClick={() => openDetailModal(item)}
                            >
                              Detail
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="has-text-centered">
                        <p className="has-text-grey">Tidak ada data</p>
                      </td>
                    </tr>
                  )}
                </tbody>
                {filtered.length > 0 && (
                  <tfoot>
                    <tr>
                      <th colSpan={3}>TOTAL</th>
                      <th className="has-text-right">{totals.count} order</th>
                      <th className="has-text-right">{toRupiah(totals.omzet)}</th>
                      <th colSpan={2} />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
            {!loading && (
              <p className="has-text-grey is-size-7">
                Menampilkan {filtered.length} dari {rows.length} data
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Modal Create Order */}
      <div className={`modal ${openCreate ? "is-active" : ""}`}>
        <div className="modal-background" onClick={() => setOpenCreate(false)} />
        <div className="modal-card" style={{ width: "90%", maxWidth: 1100 }}>
          <header className="modal-card-head">
            <p className="modal-card-title">Create Order</p>
            <button className="delete" aria-label="close" onClick={() => setOpenCreate(false)} />
          </header>
          <section className="modal-card-body">
            {/* User & Status + opsional tanggal/customer */}
            <div className="columns is-multiline">
              <div className="column is-4">
                <div className="field">
                  <label className="label">User</label>
                  <div className="control">
                    <div className="select is-fullwidth">
                      <select value={userId} onChange={(e) => setUserId(e.target.value)}>
                        <option value="">— Pilih User —</option>
                        {userOptions.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} — {u.email} [{u.role}]
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              <div className="column is-3">
                <div className="field">
                  <label className="label">Status</label>
                  <div className="control">
                    <div className="select is-fullwidth">
                      <select value={statusOrder} onChange={(e) => setStatusOrder(e.target.value)}>
                        <option value="pending">pending</option>
                        <option value="selesai">selesai</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* opsional (kirim hanya jika backend terima) */}
              <div className="column is-3">
                <div className="field">
                  <label className="label">Tanggal (opsional)</label>
                  <div className="control">
                    <input
                      className="input"
                      type="date"
                      value={tanggal}
                      onChange={(e) => setTanggal(e.target.value)}
                    />
                  </div>
                </div>
              </div>
              <div className="column is-2">
                <div className="field">
                  <label className="label">Customer (opsional)</label>
                  <div className="control">
                    <input
                      className="input"
                      type="text"
                      placeholder="Nama customer"
                      value={customer}
                      onChange={(e) => setCustomer(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Picker Item */}
            <div className="box">
              <div className="columns is-vcentered">
                <div className="column is-7">
                  <div className="field">
                    <label className="label">Pilih Barang</label>
                    <div className="control">
                      <div className="select is-fullwidth">
                        <select
                          value={selectedBarangId}
                          onChange={(e) => setSelectedBarangId(e.target.value)}
                        >
                          <option value="">— Pilih barang —</option>
                          {barangOptions.map((b) => {
                            const sisa = getSisa(b.id);
                            const maxAbs = maxAllowedAbs(b.id);
                            const disabled = maxAbs === 0;
                            return (
                              <option key={b.id} value={b.id} disabled={disabled}>
                                {b.code_barang} — {b.nama_barang} ({toRupiah(b.harga)}) · Sisa:{" "}
                                {Number.isFinite(sisa) ? sisa : "-"} · Max order:{" "}
                                {Number.isFinite(maxAbs) ? maxAbs : "-"}
                                {disabled ? " (STOK MINIMUM)" : ""}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="column is-3">
                  <div className="field">
                    <label className="label">Qty</label>
                    <div className="control">
                      <input
                        className="input"
                        type="number"
                        min="1"
                        step="1"
                        placeholder="Qty"
                        value={qtyPick}
                        onChange={(e) => setQtyPick(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && addItem()}
                      />
                    </div>
                    {selectedCanAddInfo && (
                      <p className="help">
                        Sisa: {Number.isFinite(selectedCanAddInfo.sisa) ? selectedCanAddInfo.sisa : "-"} ·
                        Maks. total: {Number.isFinite(selectedCanAddInfo.maxAbs) ? selectedCanAddInfo.maxAbs : "-"} ·
                        <strong> Maks. tambah sekarang:</strong>{" "}
                        {Number.isFinite(selectedCanAddInfo.canAdd) ? selectedCanAddInfo.canAdd : "-"}
                      </p>
                    )}
                  </div>
                </div>

                <div className="column is-2">
                  <div className="field" style={{ marginTop: "1.8rem" }}>
                    <button className="button is-primary is-fullwidth" onClick={addItem}>
                      + Tambah
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Items Table */}
            <div className="table-container">
              <table className="table is-fullwidth is-striped is-hoverable">
                <thead>
                  <tr>
                    <th style={{ width: 64 }}>No</th>
                    <th>Kode</th>
                    <th>Nama Barang</th>
                    <th className="has-text-right" style={{ width: 160 }}>
                      Harga
                    </th>
                    <th className="has-text-right" style={{ width: 120 }}>
                      Qty
                    </th>
                    <th className="has-text-right">Subtotal</th>
                    <th style={{ width: 120 }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.length ? (
                    items.map((it, idx) => (
                      <tr key={it.barang_id}>
                        <td>{idx + 1}</td>
                        <td className="has-text-weight-medium">{it.code_barang}</td>
                        <td>{it.nama_barang}</td>
                        <td className="has-text-right">
                          <input
                            className="input is-small has-text-right"
                            type="number"
                            min="0"
                            step="1"
                            value={it.harga}
                            onChange={(e) => changeHarga(it.barang_id, e.target.value)}
                          />
                        </td>
                        <td className="has-text-right">
                          <input
                            className="input is-small has-text-right"
                            type="number"
                            min="1"
                            step="1"
                            value={it.qty}
                            onChange={(e) => changeQty(it.barang_id, e.target.value)}
                          />
                        </td>
                        <td className="has-text-right">
                          {toRupiah(Number(it.harga) * Number(it.qty))}
                        </td>
                        <td>
                          <div className="buttons are-small">
                            <button
                              className="button is-danger is-light"
                              onClick={() => removeItem(it.barang_id)}
                            >
                              Hapus
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="has-text-centered">
                        <p className="has-text-grey">Belum ada item</p>
                      </td>
                    </tr>
                  )}
                </tbody>
                {items.length > 0 && (
                  <tfoot>
                    <tr>
                      <th colSpan={5} className="has-text-right">
                        TOTAL
                      </th>
                      <th className="has-text-right">{toRupiah(total)}</th>
                      <th />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </section>

          <footer className="modal-card-foot is-justify-content-flex-end">
            <button className="button" onClick={() => setOpenCreate(false)}>
              Cancel
            </button>
            <button
              className={`button is-primary ${saving ? "is-loading" : ""}`}
              onClick={submitOrder}
              disabled={saving || items.length === 0 || !userId}
            >
              Buat Order
            </button>
          </footer>
        </div>
      </div>

      {/* Modal Detail Order */}
      <div className={`modal ${openDetail ? "is-active" : ""}`}>
        <div className="modal-background" onClick={() => setOpenDetail(false)} />
        <div className="modal-card" style={{ width: "90%", maxWidth: 1100 }}>
          <header className="modal-card-head">
            <p className="modal-card-title">Detail Order</p>
            <button className="delete" aria-label="close" onClick={() => setOpenDetail(false)} />
          </header>
          <section className="modal-card-body">
            {detailErr && <div className="notification is-danger is-light">{detailErr}</div>}
            {detailLoading && (
              <progress className="progress is-small is-primary" max="100">
                Loading…
              </progress>
            )}

            {/* PRINT AREA */}
            <div ref={detailRef}>
              {detailHeader && !detailLoading && (
                <>
                  <div className="columns is-multiline">
                    <div className="column is-4">
                      <p>
                        <strong>Kode Transaksi:</strong> {detailHeader.code_trx}
                      </p>
                      <p>
                        <strong>Tanggal:</strong> {fmtTanggal(detailHeader.tanggal)}
                      </p>
                    </div>
                    <div className="column is-4">
                      <p>
                        <strong>Customer:</strong> {detailCustomer || "—"}
                      </p>
                      <p>
                        <strong>User ID:</strong> {detailHeader.user_id}
                      </p>
                    </div>
                    <div className="column is-4">
                      <p>
                        <strong>Status:</strong> {statusText(detailHeader.status)}
                      </p>
                      <p>
                        <strong>Total (header):</strong> {toRupiah(detailHeader.total_harga)}
                      </p>
                    </div>
                  </div>

                  <div className="table-container">
                    <table className="table is-fullwidth is-striped is-hoverable">
                      <thead>
                        <tr>
                          <th style={{ width: 64 }}>No</th>
                          <th>Kode</th>
                          <th>Nama Barang</th>
                          <th>SKU</th>
                          <th className="has-text-right" style={{ width: 120 }}>
                            Qty
                          </th>
                          <th className="has-text-right" style={{ width: 160 }}>
                            Harga
                          </th>
                          <th className="has-text-right">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detailItems.length ? (
                          detailItems.map((it, idx) => (
                            <tr key={it.detail_id}>
                              <td>{idx + 1}</td>
                              <td className="has-text-weight-medium">{it.code_barang}</td>
                              <td>{it.nama_barang}</td>
                              <td>{it.sku ?? "—"}</td>
                              <td className="has-text-right">{Number(it.qty)}</td>
                              <td className="has-text-right">{toRupiah(it.harga)}</td>
                              <td className="has-text-right">
                                {toRupiah(Number(it.qty) * Number(it.harga))}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={7} className="has-text-centered">
                              <p className="has-text-grey">Detail kosong</p>
                            </td>
                          </tr>
                        )}
                      </tbody>
                      {detailItems.length > 0 && (
                        <tfoot>
                          <tr>
                            <th colSpan={4} className="has-text-right">
                              TOTAL
                            </th>
                            <th className="has-text-right">{detailTotals.qty}</th>
                            <th />
                            <th className="has-text-right">{toRupiah(detailTotals.total)}</th>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                </>
              )}
            </div>
          </section>
          <footer className="modal-card-foot is-justify-content-space-between">
            <div className="buttons">
              <button
                className="button is-link"
                onClick={exportDetailCSV}
                disabled={!detailItems.length}
              >
                Export Detail CSV
              </button>
              <button className="button" onClick={printDetail} disabled={!detailItems.length}>
                Cetak
              </button>
            </div>
            <button className="button" onClick={() => setOpenDetail(false)}>
              Close
            </button>
          </footer>
        </div>
      </div>
    </section>
  );
};

export default OrdersPage;
