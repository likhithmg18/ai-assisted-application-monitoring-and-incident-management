
import axios from "axios";

// =====================================
// AXIOS CONFIGURATION
// =====================================

const api = axios.create({
  baseURL: "http://localhost:8000",
  withCredentials: true, // Send and receive HttpOnly cookies
  headers: {
    "Content-Type": "application/json",
  },
});


// =====================================
// AUTOMATIC ACCESS TOKEN INTERCEPTOR
// =====================================

// Attach the current access token to every API request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});


// =====================================
// AUTOMATIC TOKEN REFRESH
// =====================================

// Shared refresh request prevents multiple simultaneous refresh calls
let refreshPromise = null;

api.interceptors.response.use(
  (response) => response,

  async (error) => {
    const originalRequest = error.config;

    if (!originalRequest || error.response?.status !== 401) {
      return Promise.reject(error);
    }

    // Do not retry authentication endpoints
    const excludedUrls = ["/login", "/refresh", "/logout"];

    if (
      excludedUrls.some((url) =>
        originalRequest.url?.includes(url)
      ) ||
      originalRequest._retry
    ) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      // If another request is already refreshing, wait for it
      if (!refreshPromise) {
        refreshPromise = api
          .post("/refresh")
          .then((response) => {
            const newAccessToken = response.data.access_token;

            localStorage.setItem("access_token", newAccessToken);

            return newAccessToken;
          })
          .finally(() => {
            refreshPromise = null;
          });
      }

      const newAccessToken = await refreshPromise;

      // Retry the original request with the new access token
      originalRequest.headers.Authorization =
        `Bearer ${newAccessToken}`;

      return api(originalRequest);

    } catch (refreshError) {
      // Refresh failed: clear the local session
      localStorage.removeItem("access_token");

      window.dispatchEvent(
        new Event("auth:session-expired")
      );

      return Promise.reject(refreshError);
    }
  }
);


// =====================================
// USER LOGIN API
// =====================================

export const loginUser = async (username, password) => {
  const formData = new URLSearchParams();

  formData.append("username", username);
  formData.append("password", password);

  const response = await api.post("/login", formData, {
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
  });

  localStorage.setItem(
    "access_token",
    response.data.access_token
  );

  return response.data;
};


// =====================================
// GET LOGGED-IN USER PROFILE
// =====================================

export const getMyProfile = async () => {
  const response = await api.get("/users/me");

  return response.data;
};


// =====================================
// GET INCIDENTS WITH SEARCH AND FILTERS
// =====================================

export const getIncidents = async (filters = {}) => {
  const response = await api.get("/incidents", {
    params: {
      severity: filters.severity || undefined,
      status: filters.status || undefined,
      search: filters.search?.trim() || undefined,
    },
  });

  return response.data;
};


// =====================================
// CREATE INCIDENT API
// =====================================

export const createIncident = async (incidentData) => {
  const response = await api.post("/incidents", incidentData);

  return response.data;
};


// =====================================
// UPDATE INCIDENT API
// =====================================

export const updateIncident = async (incidentId, incidentData) => {
  const response = await api.put(
    `/incidents/${incidentId}`,
    incidentData
  );

  return response.data;
};


// =====================================
// DELETE INCIDENT API
// =====================================

export const deleteIncident = async (incidentId) => {
  const response = await api.delete(
    `/incidents/${incidentId}`
  );

  return response.data;
};


// =====================================
// USER LOGOUT
// =====================================

export const logoutUser = async () => {
  try {
    // Revoke refresh token on the backend
    await api.post("/logout");
  } finally {
    // Clear access token from the browser
    localStorage.removeItem("access_token");
  }
};


// =====================================
// EXPORT AXIOS INSTANCE
// =====================================

export default api;
