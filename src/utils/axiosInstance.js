import axios from "axios";

const axiosInstance = axios.create({
  baseURL: "http://localhost/backend-mkn/",
  withCredentials: false, // tidak pakai cookie
});

// Tambahin interceptor buat setiap request
axiosInstance.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");
    if (token) {
      config.headers["Authorization"] = token; // tanpa Bearer
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

export default axiosInstance;
