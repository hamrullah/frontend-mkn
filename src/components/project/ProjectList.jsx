import React, { useEffect, useState } from "react";
import axios from "axios";

const API_BASE = "http://localhost/backend-mkn/Api_v1";
const RESOURCE = "Login"; // ubah ke "Login" kalau routing backendmu memang di /Login/...

const LokasiList = () => {
  const [lokasi, setLokasi] = useState([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState("add"); // 'add' | 'edit'
  const [current, setCurrent] = useState({ id: null, nama_lokasi: "" });
  const [deletingId, setDeletingId] = useState(null);

  const token = localStorage.getItem("token") || "YOUR_ACCESS_TOKEN";
  const authHeaders = {
    Authorization: `${token}`, // kalau backendmu tidak pakai Bearer, sesuaikan
    "Content-Type": "application/json",
  };

  useEffect(() => {
    getLokasi();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const normalizeRows = (data) =>
    Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];

  const getLokasi = async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await axios.post(
        `${API_BASE}/${RESOURCE}/listLokasi`,
        { limit: 10, offset: 0 },
        { headers: authHeaders }
      );
      setLokasi(normalizeRows(data));
    } catch (e) {
      console.error(e);
      setError("Gagal mengambil data lokasi");
    } finally {
      setLoading(false);
    }
  };

  const openAdd = () => {
    setModalMode("add");
    setCurrent({ id: null, nama_lokasi: "" });
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setModalMode("edit");
    setCurrent({ id: row.id, nama_lokasi: row.nama_lokasi });
    setModalOpen(true);
  };

  const save = async () => {
    if (!current.nama_lokasi.trim()) {
      alert("Nama lokasi tidak boleh kosong");
      return;
    }
    try {
      const url =
        modalMode === "add"
          ? `${API_BASE}/${RESOURCE}/addLokasi`
          : `${API_BASE}/${RESOURCE}/updateLokasi`;
      const payload =
        modalMode === "add"
          ? { nama_lokasi: current.nama_lokasi }
          : { id: current.id, nama_lokasi: current.nama_lokasi };

      await axios.post(url, payload, { headers: authHeaders });
      setModalOpen(false);
      getLokasi();
    } catch (e) {
      console.error(e);
      alert(modalMode === "add" ? "Gagal menambahkan lokasi" : "Gagal mengupdate lokasi");
    }
  };

  const remove = async (id) => {
    if (!window.confirm("Yakin ingin menghapus lokasi ini?")) return;
    try {
      setDeletingId(id);
      await axios.post(
        `${API_BASE}/${RESOURCE}/deleteLokasi`,
        { id },
        { headers: authHeaders }
      );
      // optimistik
      setLokasi((prev) => prev.filter((x) => x.id !== id));
    } catch (e) {
      console.error(e);
      alert("Gagal menghapus lokasi");
    } finally {
      setDeletingId(null);
    }
  };

  const filtered = lokasi.filter((x) =>
    [x.code_lokasi, x.nama_lokasi]
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase())
  );

  return (
    <section className="section">
      <div className="container">
        {/* Header + Toolbar */}
        <nav className="level">
          <div className="level-left">
            <div>
              <h1 className="title">Lokasi</h1>
              <p className="subtitle is-6">List of Lokasi</p>
            </div>
          </div>
          <div className="level-right">
            <div className="field has-addons">
              <p className="control is-expanded">
                <input
                  className="input"
                  type="text"
                  placeholder="Cari lokasi..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </p>
              <p className="control">
                <button className="button is-primary" onClick={openAdd}>
                  <span className="icon">+</span>
                  <span>Add Lokasi</span>
                </button>
              </p>
            </div>
          </div>
        </nav>

        {/* Alerts / Loader */}
        {error && <div className="notification is-danger is-light">{error}</div>}
        {loading && (
          <progress className="progress is-small is-primary" max="100">
            Loading…
          </progress>
        )}

        {/* Card + Table */}
        <div className="card">
          <div className="card-content">
            <div className="table-container">
              <table className="table is-fullwidth is-striped is-hoverable">
                <thead>
                  <tr>
                    <th style={{ width: 64 }}>No</th>
                    <th>Code Lokasi</th>
                    <th>Nama Lokasi</th>
                    <th>Status</th>
                    <th style={{ width: 170 }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length ? (
                    filtered.map((item, idx) => (
                      <tr key={item.id}>
                        <td>{idx + 1}</td>
                        <td className="has-text-weight-medium">{item.code_lokasi}</td>
                        <td>{item.nama_lokasi}</td>
                        <td>
                          <span
                            className={`tag ${
                              Number(item.status) === 1
                                ? "is-success is-light"
                                : "is-danger is-light"
                            }`}
                          >
                            {Number(item.status) === 1 ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td>
                          <div className="buttons are-small">
                            <button
                              className="button is-info is-light"
                              onClick={() => openEdit(item)}
                            >
                              Edit
                            </button>
                            <button
                              className={`button is-danger ${
                                deletingId === item.id ? "is-loading" : "is-light"
                              }`}
                              onClick={() => remove(item.id)}
                              disabled={deletingId === item.id}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="has-text-centered">
                        <p className="has-text-grey">Tidak ada data</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer kecil (opsional) */}
            {!loading && (
              <p className="has-text-grey is-size-7">
                Menampilkan {filtered.length} dari {lokasi.length} data
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Modal */}
      <div className={`modal ${modalOpen ? "is-active" : ""}`}>
        <div className="modal-background" onClick={() => setModalOpen(false)} />
        <div className="modal-card">
          <header className="modal-card-head">
            <p className="modal-card-title">
              {modalMode === "add" ? "Add Lokasi" : "Edit Lokasi"}
            </p>
            <button
              className="delete"
              aria-label="close"
              onClick={() => setModalOpen(false)}
            />
          </header>
          <section className="modal-card-body">
            <div className="field">
              <label className="label">Nama Lokasi</label>
              <div className="control">
                <input
                  className="input"
                  type="text"
                  placeholder="Nama Lokasi"
                  value={current.nama_lokasi}
                  onChange={(e) =>
                    setCurrent((p) => ({ ...p, nama_lokasi: e.target.value }))
                  }
                />
              </div>
            </div>
          </section>
          <footer className="modal-card-foot is-justify-content-flex-end">
            <button className="button" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button className="button is-primary" onClick={save}>
              {modalMode === "add" ? "Save" : "Update"}
            </button>
          </footer>
        </div>
      </div>
    </section>
  );
};

export default LokasiList;
