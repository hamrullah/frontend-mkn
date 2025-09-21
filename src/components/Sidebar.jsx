import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { IoPerson, IoPricetag, IoHome, IoLogOut } from "react-icons/io5";
import { useDispatch, useSelector } from "react-redux";
import { LogOut, reset } from "../features/authSlice";

const Sidebar = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);

  const logout = () => {
    dispatch(LogOut());
    dispatch(reset());
    navigate("/");
  };

  const isAdmin = user && user.role === "ADMIN";

  const roleLabel = user?.role || "GUEST";
  const roleTagClass =
    roleLabel === "ADMIN" ? "tag is-danger is-light" : "tag is-info is-light";

  return (
    <div>
      <aside className="menu pl-2 has-shadow">
        {/* Info akun + role */}
        <p className="menu-label">Akun</p>
        <ul className="menu-list">
          <li>
            <span className="icon-text" style={{ alignItems: "center" }}>
              <span className="icon">
                <IoPerson />
              </span>
              <span>
                {user?.name || user?.email || "User"}
              </span>
              <span className={`${roleTagClass} ml-2`}>Role: {roleLabel}</span>
            </span>
          </li>
        </ul>

        <p className="menu-label">General</p>
        <ul className="menu-list">
          {isAdmin && (
            <>
              <li>
                <NavLink to={"/dashboard"}>
                  <IoHome /> Dashboard
                </NavLink>
              </li>
              <li>
                <NavLink to={"/projects"}>
                  <IoPricetag /> Lokasi
                </NavLink>
              </li>
              <li>
                <NavLink to={"/barangs"}>
                  <IoPricetag /> Barang
                </NavLink>
              </li>
              <li>
                <NavLink to={"/inventory"}>
                  <IoPricetag /> Inventory
                </NavLink>
              </li>
            </>
          )}

          {/* Transaksi bisa diakses semua role */}
          <li>
            <NavLink to={"/transactions"}>
              <IoPricetag /> Transaksi
            </NavLink>
          </li>
        </ul>

        

        <p className="menu-label">Settings</p>
        <ul className="menu-list">
          <li>
            <button onClick={logout} className="button is-white">
              <IoLogOut /> Logout
            </button>
          </li>
        </ul>
      </aside>
    </div>
  );
};

export default Sidebar;
