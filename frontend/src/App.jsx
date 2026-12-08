
import { useState, useEffect } from "react";
import "./App.css";

import {
  loginUser,
  getMyProfile,
  getIncidents,
  createIncident,
  updateIncident,
  deleteIncident,
  logoutUser,
  default as api
} from "./services/api";

function App() {
  // =====================================
  // AUTHENTICATION STATES
  // =====================================

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const [isAuthenticated, setIsAuthenticated] = useState(
    Boolean(localStorage.getItem("access_token"))
  );

  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);

  // =====================================
  // INCIDENT STATES
  // =====================================

  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // SEARCH AND FILTER STATES
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedSeverity, setSelectedSeverity] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("");

  const [activeFilters, setActiveFilters] = useState({
    search: "",
    severity: "",
    status: ""
  });

  const [showForm, setShowForm] = useState(false);
  const [editingIncidentId, setEditingIncidentId] = useState(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState("LOW");
  const [status, setStatus] = useState("OPEN");

  const [successMessage, setSuccessMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // =====================================
  // SIDEBAR NAVIGATION
  // =====================================

  const [activePage, setActivePage] = useState("Dashboard");

  // =====================================
  // MONITORING STATES
  // =====================================

  // Backend health
  const [healthStatus, setHealthStatus] = useState("CHECKING");
  const [healthMessage, setHealthMessage] = useState(
    "Waiting for the first health check..."
  );
  const [healthLastChecked, setHealthLastChecked] = useState(null);
  const [healthHttpStatus, setHealthHttpStatus] = useState(null);

  // PostgreSQL database health
  const [databaseStatus, setDatabaseStatus] = useState("CHECKING");
  const [databaseMessage, setDatabaseMessage] = useState(
    "Waiting for the first database check..."
  );
  const [databaseLastChecked, setDatabaseLastChecked] = useState(null);
  const [databaseHttpStatus, setDatabaseHttpStatus] = useState(null);

  const [checkingHealth, setCheckingHealth] = useState(false);

  // =====================================
  // ROLE CHECK
  // =====================================

  const isAdmin = profile?.role === "ADMIN";
  const isEmployee = profile?.role === "EMPLOYEE";

  // =====================================
  // HANDLE AUTHENTICATION FAILURE
  // =====================================

  const handleAuthenticationFailure = () => {
    localStorage.removeItem("access_token");

    setIsAuthenticated(false);
    setProfile(null);
    setIncidents([]);
    setShowForm(false);

    setUsername("");
    setPassword("");

    setError("Your session has expired. Please log in again.");
  };

  // =====================================
  // LISTEN FOR SESSION EXPIRY
  // =====================================

  useEffect(() => {
    const handleSessionExpired = () => {
      handleAuthenticationFailure();
    };

    window.addEventListener(
      "auth:session-expired",
      handleSessionExpired
    );

    return () => {
      window.removeEventListener(
        "auth:session-expired",
        handleSessionExpired
      );
    };
  }, []);

  // =====================================
  // FETCH PROFILE AND INCIDENTS AFTER LOGIN
  // =====================================

  useEffect(() => {
    if (isAuthenticated) {
      fetchProfile();
      fetchIncidents();
    }
  }, [isAuthenticated]);

  // =====================================
  // FETCH USER PROFILE
  // =====================================

  const fetchProfile = async () => {
    setProfileLoading(true);

    try {
      const data = await getMyProfile();
      setProfile(data);
    } catch (err) {
      if (err.response?.status === 401) {
        handleAuthenticationFailure();
      } else {
        setError(
          err.response?.data?.detail ||
          "Unable to load user profile"
        );
      }
    } finally {
      setProfileLoading(false);
    }
  };

  // =====================================
  // LOGIN FUNCTION
  // =====================================

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");

    try {
      await loginUser(username, password);

      setPassword("");
      setProfile(null);
      setActivePage("Dashboard");

      setIsAuthenticated(true);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Login failed"
      );
    }
  };

  // =====================================
  // FETCH INCIDENTS
  // =====================================

  const fetchIncidents = async (filters = activeFilters) => {
    setLoading(true);

    try {
      const data = await getIncidents(filters);
      setIncidents(data.incidents);
      setError("");
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to load incidents"
      );

      if (err.response?.status === 401) {
        handleAuthenticationFailure();
      }
    } finally {
      setLoading(false);
    }
  };

  // =====================================
  // MONITOR BACKEND AND DATABASE HEALTH
  // =====================================

  const checkSystemHealth = async () => {
    setCheckingHealth(true);

    const checkedAt = new Date();

    const backendCheck = api.get("/health");
    const databaseCheck = api.get("/health/database");

    const [backendResult, databaseResult] = await Promise.allSettled([
      backendCheck,
      databaseCheck
    ]);

    // BACKEND RESULT

    if (backendResult.status === "fulfilled") {
      const response = backendResult.value;

      setHealthStatus("HEALTHY");
      setHealthHttpStatus(response.status);

      setHealthMessage(
        response.data?.message ||
        response.data?.status ||
        "Backend is responding successfully."
      );
    } else {
      const err = backendResult.reason;

      setHealthStatus("UNAVAILABLE");
      setHealthHttpStatus(err.response?.status || null);

      setHealthMessage(
        err.response
          ? "Backend responded with an error."
          : "Unable to connect to the backend server."
      );
    }

    // DATABASE RESULT

    if (databaseResult.status === "fulfilled") {
      const response = databaseResult.value;
      const isConnected = response.data?.database === "connected";

      setDatabaseStatus(isConnected ? "HEALTHY" : "UNAVAILABLE");
      setDatabaseHttpStatus(response.status);

      setDatabaseMessage(
        response.data?.message ||
        (isConnected
          ? "PostgreSQL is responding successfully."
          : "PostgreSQL is not connected.")
      );
    } else {
      const err = databaseResult.reason;

      setDatabaseStatus("UNAVAILABLE");
      setDatabaseHttpStatus(err.response?.status || null);

      setDatabaseMessage(
        err.response?.status === 503
          ? "Backend is reachable, but PostgreSQL is unavailable."
          : err.response
            ? "Database health check returned an error."
            : "Unable to reach the database health endpoint."
      );
    }

    setHealthLastChecked(checkedAt);
    setDatabaseLastChecked(checkedAt);
    setCheckingHealth(false);
  };

  // =====================================
  // AUTOMATIC HEALTH CHECK
  // Runs only on Monitoring page
  // =====================================

  useEffect(() => {
    if (!isAuthenticated || activePage !== "Monitoring") {
      return;
    }

    let isMounted = true;

    const performHealthCheck = async () => {
      setCheckingHealth(true);

      const checkedAt = new Date();

      const [backendResult, databaseResult] = await Promise.allSettled([
        api.get("/health"),
        api.get("/health/database")
      ]);

      if (!isMounted) return;

      // BACKEND RESULT

      if (backendResult.status === "fulfilled") {
        const response = backendResult.value;

        setHealthStatus("HEALTHY");
        setHealthHttpStatus(response.status);

        setHealthMessage(
          response.data?.message ||
          response.data?.status ||
          "Backend is responding successfully."
        );
      } else {
        const err = backendResult.reason;

        setHealthStatus("UNAVAILABLE");
        setHealthHttpStatus(err.response?.status || null);

        setHealthMessage(
          err.response
            ? "Backend responded with an error."
            : "Unable to connect to the backend server."
        );
      }

      // DATABASE RESULT

      if (databaseResult.status === "fulfilled") {
        const response = databaseResult.value;
        const isConnected = response.data?.database === "connected";

        setDatabaseStatus(isConnected ? "HEALTHY" : "UNAVAILABLE");
        setDatabaseHttpStatus(response.status);

        setDatabaseMessage(
          response.data?.message ||
          (isConnected
            ? "PostgreSQL is responding successfully."
            : "PostgreSQL is not connected.")
        );
      } else {
        const err = databaseResult.reason;

        setDatabaseStatus("UNAVAILABLE");
        setDatabaseHttpStatus(err.response?.status || null);

        setDatabaseMessage(
          err.response?.status === 503
            ? "Backend is reachable, but PostgreSQL is unavailable."
            : err.response
              ? "Database health check returned an error."
              : "Unable to reach the database health endpoint."
        );
      }

      setHealthLastChecked(checkedAt);
      setDatabaseLastChecked(checkedAt);
      setCheckingHealth(false);
    };

    performHealthCheck();

    const intervalId = setInterval(
      performHealthCheck,
      10000
    );

    return () => {
      isMounted = false;
      clearInterval(intervalId);
    };
  }, [isAuthenticated, activePage]);

  // =====================================
  // APPLY SEARCH AND FILTERS
  // =====================================

  const handleApplyFilters = async () => {
    const filters = {
      search: searchTerm.trim(),
      severity: selectedSeverity,
      status: selectedStatus
    };

    setActiveFilters(filters);
    await fetchIncidents(filters);
  };

  // =====================================
  // CLEAR SEARCH AND FILTERS
  // =====================================

  const handleClearFilters = async () => {
    const emptyFilters = {
      search: "",
      severity: "",
      status: ""
    };

    setSearchTerm("");
    setSelectedSeverity("");
    setSelectedStatus("");
    setActiveFilters(emptyFilters);

    await fetchIncidents(emptyFilters);
  };

  // =====================================
  // RESET INCIDENT FORM
  // =====================================

  const resetForm = () => {
    setTitle("");
    setDescription("");
    setSeverity("LOW");
    setStatus("OPEN");

    setEditingIncidentId(null);
    setShowForm(false);
  };

  // =====================================
  // OPEN ADD INCIDENT FORM
  // =====================================

  const handleAddClick = () => {
    resetForm();

    setError("");
    setSuccessMessage("");

    setShowForm(true);
  };

  // =====================================
  // OPEN EDIT INCIDENT FORM
  // ADMIN ONLY
  // =====================================

  const handleEditClick = (incident) => {
    if (!isAdmin) {
      return;
    }

    setEditingIncidentId(incident.id);

    setTitle(incident.title);
    setDescription(incident.description);
    setSeverity(incident.severity);
    setStatus(incident.status);

    setError("");
    setSuccessMessage("");

    setShowForm(true);
  };

  // =====================================
  // CREATE INCIDENT
  // =====================================

  const handleCreateIncident = async (e) => {
    e.preventDefault();

    setError("");
    setSuccessMessage("");
    setSubmitting(true);

    const incidentData = {
      title,
      description,
      severity,
      status
    };

    try {
      await createIncident(incidentData);

      setSuccessMessage("Incident created successfully!");

      resetForm();
      await fetchIncidents();
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to create incident"
      );

      if (err.response?.status === 401) {
        handleAuthenticationFailure();
      }
    } finally {
      setSubmitting(false);
    }
  };

  // =====================================
  // UPDATE INCIDENT
  // ADMIN ONLY
  // =====================================

  const handleUpdateIncident = async (e) => {
    e.preventDefault();

    if (!isAdmin) {
      return;
    }

    setError("");
    setSuccessMessage("");
    setSubmitting(true);

    const incidentData = {
      title,
      description,
      severity,
      status
    };

    try {
      await updateIncident(
        editingIncidentId,
        incidentData
      );

      setSuccessMessage("Incident updated successfully!");

      resetForm();
      await fetchIncidents();
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to update incident"
      );

      if (err.response?.status === 401) {
        handleAuthenticationFailure();
      }
    } finally {
      setSubmitting(false);
    }
  };

  // =====================================
  // DELETE INCIDENT
  // ADMIN ONLY
  // =====================================

  const handleDeleteIncident = async (incident) => {
    if (!isAdmin) {
      return;
    }

    const confirmDelete = window.confirm(
      `Are you sure you want to delete "${incident.title}"?`
    );

    if (!confirmDelete) {
      return;
    }

    setError("");
    setSuccessMessage("");

    try {
      await deleteIncident(incident.id);

      setSuccessMessage("Incident deleted successfully!");

      await fetchIncidents();
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to delete incident"
      );

      if (err.response?.status === 401) {
        handleAuthenticationFailure();
      }
    }
  };

  // =====================================
  // LOGOUT FUNCTION
  // =====================================

  const handleLogout = async () => {
    setIsAuthenticated(false);
    setProfile(null);
    setIncidents([]);

    setUsername("");
    setPassword("");

    setError("");
    setSuccessMessage("");

    resetForm();

    try {
      await logoutUser();
    } catch (err) {
      console.error("Logout request failed:", err);
    }
  };

  // =====================================
  // DASHBOARD STATISTICS
  // =====================================

  const openCount = incidents.filter(
    (incident) => incident.status === "OPEN"
  ).length;

  const criticalCount = incidents.filter(
    (incident) => incident.severity === "CRITICAL"
  ).length;

  const resolvedCount = incidents.filter(
    (incident) => incident.status === "RESOLVED"
  ).length;

  // =====================================
  // LOGIN SCREEN
  // =====================================

  if (!isAuthenticated) {
    return (
      <div className="login-container">
        <form
          className="login-box"
          onSubmit={handleLogin}
        >
          <h1>IncidentAI</h1>

          <p>Application Monitoring System</p>

          <h2>Welcome Back</h2>

          <input
            type="text"
            placeholder="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />

          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          {error && (
            <p className="error-message">{error}</p>
          )}

          <button type="submit">
            Login
          </button>
        </form>
      </div>
    );
  }

  // =====================================
  // PROFILE LOADING
  // =====================================

  if (profileLoading && !profile) {
    return (
      <div className="login-container">
        <h2>Loading your profile...</h2>
      </div>
    );
  }

  // =====================================
  // INCIDENT MANAGEMENT CONTENT
  // =====================================

  const incidentContent = (
    <section className="incident-section">

      <div className="incident-header">
        <h2>Recent Incidents</h2>

        <button onClick={handleAddClick}>
          + Add Incident
        </button>
      </div>

      {/* SEARCH AND FILTER CONTROLS */}

      <div className="incident-filters">

        <div className="filter-field">
          <label htmlFor="incident-search">
            Search incidents
          </label>

          <input
            id="incident-search"
            type="text"
            placeholder="Search by incident title..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="filter-field">
          <label htmlFor="severity-filter">
            Filter by severity
          </label>

          <select
            id="severity-filter"
            value={selectedSeverity}
            onChange={(e) => setSelectedSeverity(e.target.value)}
          >
            <option value="">All Severities</option>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="CRITICAL">Critical</option>
          </select>
        </div>

        <div className="filter-field">
          <label htmlFor="status-filter">
            Filter by status
          </label>

          <select
            id="status-filter"
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
          >
            <option value="">All Statuses</option>
            <option value="OPEN">Open</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
          </select>
        </div>

        <div className="filter-actions">
          <button
            type="button"
            onClick={handleApplyFilters}
            disabled={loading}
          >
            Apply Filters
          </button>

          <button
            type="button"
            onClick={handleClearFilters}
            disabled={loading}
          >
            Clear Filters
          </button>
        </div>
      </div>

      {/* SUCCESS MESSAGE */}

      {successMessage && (
        <p className="success-message">
          {successMessage}
        </p>
      )}

      {/* ERROR MESSAGE */}

      {error && (
        <p className="error-message">
          {error}
        </p>
      )}

      {/* ADD / EDIT FORM */}

      {showForm && (
        <form
          className="incident-form"
          onSubmit={
            editingIncidentId !== null
              ? handleUpdateIncident
              : handleCreateIncident
          }
        >
          <h3>
            {editingIncidentId !== null
              ? "Edit Incident"
              : "Create New Incident"}
          </h3>

          <label>Incident Title</label>

          <input
            type="text"
            placeholder="Enter incident title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            minLength={3}
            maxLength={200}
            required
          />

          <label>Description</label>

          <textarea
            placeholder="Describe the incident"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            minLength={5}
            required
          />

          <label>Severity</label>

          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
          >
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="CRITICAL">Critical</option>
          </select>

          <label>Status</label>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="OPEN">Open</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
          </select>

          <button
            type="submit"
            disabled={submitting}
          >
            {submitting
              ? "Saving..."
              : editingIncidentId !== null
                ? "Update Incident"
                : "Create Incident"}
          </button>

          <button
            type="button"
            onClick={resetForm}
            disabled={submitting}
          >
            Cancel
          </button>
        </form>
      )}

      {/* INCIDENT TABLE */}

      {loading ? (
        <p>Loading incidents...</p>
      ) : incidents.length === 0 ? (
        <p>No incidents found.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Incident</th>
              <th>Severity</th>
              <th>Status</th>
              <th>Created At</th>

              {isAdmin && (
                <th>Action</th>
              )}
            </tr>
          </thead>

          <tbody>
            {incidents.map((incident) => (
              <tr key={incident.id}>
                <td>{incident.id}</td>
                <td>{incident.title}</td>
                <td>{incident.severity}</td>
                <td>{incident.status}</td>

                <td>
                  {new Date(
                    incident.created_at
                  ).toLocaleString()}
                </td>

                {/* ADMIN-ONLY ACTIONS */}

                {isAdmin && (
                  <td>
                    <button
                      onClick={() => handleEditClick(incident)}
                    >
                      Edit
                    </button>

                    <button
                      onClick={() => handleDeleteIncident(incident)}
                    >
                      Delete
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );

  // =====================================
  // MONITORING PAGE CONTENT
  // =====================================

  const monitoringContent = (
    <section className="incident-section">

      <div className="incident-header">
        <h2>Application Health Monitoring</h2>

        <button
          onClick={checkSystemHealth}
          disabled={checkingHealth}
        >
          {checkingHealth ? "Checking..." : "Check Now"}
        </button>
      </div>

      <div className="summary-cards">

        {/* BACKEND STATUS CARD */}

        <div className="card">
          <h3>Backend Status</h3>

          <h2 className={`health-status ${healthStatus.toLowerCase()}`}>
            {healthStatus === "CHECKING"
              ? "Checking..."
              : healthStatus === "HEALTHY"
                ? "Healthy"
                : "Unavailable"}
          </h2>

          <p>HTTP: {healthHttpStatus || "--"}</p>
        </div>

        {/* DATABASE STATUS CARD */}

        <div className="card">
          <h3>Database Status</h3>

          <h2 className={`health-status ${databaseStatus.toLowerCase()}`}>
            {databaseStatus === "CHECKING"
              ? "Checking..."
              : databaseStatus === "HEALTHY"
                ? "Connected"
                : "Unavailable"}
          </h2>

          <p>HTTP: {databaseHttpStatus || "--"}</p>
        </div>

        {/* MONITORING INTERVAL CARD */}

        <div className="card">
          <h3>Monitoring Interval</h3>
          <h2>10 sec</h2>
        </div>

      </div>

      {/* BACKEND HEALTH DETAILS */}

      <div className="monitoring-details">

        <h3>Backend Health Details</h3>

        <p>
          <strong>Endpoint:</strong> http://localhost:8000/health
        </p>

        <p>
          <strong>Status:</strong> {healthMessage}
        </p>

        <p>
          <strong>Last checked:</strong>{" "}
          {healthLastChecked
            ? healthLastChecked.toLocaleString()
            : "Not checked yet"}
        </p>

        <hr />

        {/* DATABASE HEALTH DETAILS */}

        <h3>PostgreSQL Database Details</h3>

        <p>
          <strong>Endpoint:</strong> http://localhost:8000/health/database
        </p>

        <p>
          <strong>Status:</strong> {databaseMessage}
        </p>

        <p>
          <strong>Last checked:</strong>{" "}
          {databaseLastChecked
            ? databaseLastChecked.toLocaleString()
            : "Not checked yet"}
        </p>

        <p className="monitoring-note">
          Backend and database health checks run automatically every 10 seconds
          while this page is open. The manual button checks both immediately.
        </p>

      </div>

    </section>
  );

  // =====================================
  // DASHBOARD
  // =====================================

  return (
    <div className="app">

      {/* SIDEBAR */}

      <aside className="sidebar">

        <h2>IncidentAI</h2>

        <nav>

          <p
            className={activePage === "Dashboard" ? "active" : ""}
            onClick={() => {
              setActivePage("Dashboard");
              setShowForm(false);
            }}
          >
            Dashboard
          </p>

          <p
            className={activePage === "Incidents" ? "active" : ""}
            onClick={() => {
              setActivePage("Incidents");
              setShowForm(false);
            }}
          >
            Incidents
          </p>

          <p
            className={activePage === "Monitoring" ? "active" : ""}
            onClick={() => setActivePage("Monitoring")}
          >
            Monitoring
          </p>

          <p
            className={activePage === "Logs" ? "active" : ""}
            onClick={() => setActivePage("Logs")}
          >
            Logs
          </p>

          <p
            className={activePage === "Settings" ? "active" : ""}
            onClick={() => setActivePage("Settings")}
          >
            Settings
          </p>

        </nav>

      </aside>

      {/* MAIN CONTENT */}

      <main className="main-content">

        {/* HEADER */}

        <header className="topbar">

          <h1>
            {activePage === "Dashboard"
              ? "Application Monitoring"
              : activePage}
          </h1>

          <div>

            <span>
              Welcome, {profile?.username || "User"}
            </span>

            {profile && (
              <span className="role-badge">
                {profile.role}
              </span>
            )}

            <button onClick={handleLogout}>
              Logout
            </button>

          </div>

        </header>

        {/* DASHBOARD PAGE */}

        {activePage === "Dashboard" && (
          <>
            {isAdmin && (
              <p className="success-message">
                You are logged in as Administrator.
                You have full incident management access.
              </p>
            )}

            {isEmployee && (
              <p>
                You are logged in as Employee.
                You can view and create incidents.
              </p>
            )}

            {/* SUMMARY CARDS */}

            <section className="summary-cards">

              <div className="card">
                <h3>Total Incidents</h3>
                <h2>{incidents.length}</h2>
              </div>

              <div className="card">
                <h3>Open Incidents</h3>
                <h2>{openCount}</h2>
              </div>

              <div className="card">
                <h3>Critical Incidents</h3>
                <h2>{criticalCount}</h2>
              </div>

              <div className="card">
                <h3>Resolved Incidents</h3>
                <h2>{resolvedCount}</h2>
              </div>

            </section>

            {/* RECENT INCIDENTS */}

            {incidentContent}
          </>
        )}

        {/* INCIDENTS PAGE */}

        {activePage === "Incidents" && (
          <>
            {incidentContent}
          </>
        )}

        {/* MONITORING PAGE */}

        {activePage === "Monitoring" && (
          <>
            {monitoringContent}
          </>
        )}

        {/* LOGS PAGE */}

        {activePage === "Logs" && (
          <section className="incident-section">
            <h2>Application Logs</h2>

            <p>
              Centralized log collection and searching will
              be implemented in a later development stage.
            </p>

            <p>
              Planned tool: Grafana Loki.
            </p>
          </section>
        )}

        {/* SETTINGS PAGE */}

        {activePage === "Settings" && (
          <section className="incident-section">
            <h2>Settings</h2>

            <p>
              Application settings and user preferences will
              be implemented in a later development stage.
            </p>
          </section>
        )}

      </main>

    </div>
  );
}

export default App;
