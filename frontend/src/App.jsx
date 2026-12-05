
import { useState, useEffect } from "react";
import "./App.css";

import {
  loginUser,
  getMyProfile,
  getIncidents,
  createIncident,
  updateIncident,
  deleteIncident,
  logoutUser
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

  const [showForm, setShowForm] = useState(false);
  const [editingIncidentId, setEditingIncidentId] = useState(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState("LOW");
  const [status, setStatus] = useState("OPEN");

  const [successMessage, setSuccessMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);


  // =====================================
  // ROLE CHECK
  // =====================================

  const isAdmin = profile?.role === "ADMIN";
  const isEmployee = profile?.role === "EMPLOYEE";


  // =====================================
  // HANDLE AUTHENTICATION FAILURE
  // =====================================

  const handleAuthenticationFailure = () => {

    // Clear the local session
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

  const fetchIncidents = async () => {

    setLoading(true);

    try {

      const data = await getIncidents();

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

    // Clear the UI immediately
    setIsAuthenticated(false);
    setProfile(null);
    setIncidents([]);

    setUsername("");
    setPassword("");

    setError("");
    setSuccessMessage("");

    resetForm();

    // Revoke refresh token on the backend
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
  // DASHBOARD
  // =====================================

  return (

    <div className="app">

      {/* SIDEBAR */}

      <aside className="sidebar">

        <h2>IncidentAI</h2>

        <nav>
          <p>Dashboard</p>
          <p>Incidents</p>
          <p>Monitoring</p>
          <p>Logs</p>
          <p>Settings</p>
        </nav>

      </aside>


      {/* MAIN CONTENT */}

      <main className="main-content">

        {/* HEADER */}

        <header className="topbar">

          <h1>Application Monitoring</h1>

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


        {/* ROLE INFORMATION */}

        {isAdmin && (
          <p className="success-message">
            You are logged in as Administrator. You have full incident management access.
          </p>
        )}

        {isEmployee && (
          <p>
            You are logged in as Employee. You can view and create incidents.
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


        {/* INCIDENT MANAGEMENT */}

        <section className="incident-section">

          <div className="incident-header">

            <h2>Recent Incidents</h2>

            <button onClick={handleAddClick}>
              + Add Incident
            </button>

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

      </main>

    </div>

  );

}

export default App;
