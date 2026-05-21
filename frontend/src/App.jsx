import React, { useEffect, useMemo, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
const AUTH_STORAGE_KEY = "lumashare_auth";

function getSavedAuth() {
  try {
    const auth = JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY));
    return auth?.token ? auth : { token: null, user: null };
  } catch {
    return { token: null, user: null };
  }
}

async function readApiError(response) {
  try {
    const data = await response.json();
    if (Array.isArray(data.detail)) {
      return data.detail.map((error) => error.msg).join(" ");
    }
    return data.detail || data.message || "Request failed";
  } catch {
    return "Request failed";
  }
}

function formatDate(value) {
  if (!value) return "Just now";
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

function initials(email) {
  return (email || "U").split("@")[0].slice(0, 2).toUpperCase();
}

function App() {
  const savedAuth = useMemo(getSavedAuth, []);
  const [token, setToken] = useState(savedAuth.token);
  const [user, setUser] = useState(savedAuth.user);
  const [email, setEmail] = useState(savedAuth.user?.email || "");
  const [password, setPassword] = useState("");
  const [posts, setPosts] = useState([]);
  const [caption, setCaption] = useState("");
  const [file, setFile] = useState(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState("feed");

  async function apiRequest(path, options = {}) {
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
      },
    });

    if (!response.ok) {
      throw new Error(await readApiError(response));
    }

    if (response.status === 204) {
      return null;
    }

    return response.json();
  }

  function saveAuth(nextToken, nextUser) {
    const auth = { token: nextToken, user: nextUser };
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth));
    localStorage.removeItem("lumashare_demo_auth");
    setToken(nextToken);
    setUser(nextUser);
  }

  async function loadCurrentUser(nextToken = token) {
    const response = await fetch(`${API_URL}/users/me`, {
      headers: { Authorization: `Bearer ${nextToken}` },
    });

    if (!response.ok) {
      throw new Error(await readApiError(response));
    }

    return response.json();
  }

  async function refreshFeed() {
    if (!token) return;

    setLoading(true);
    setMessage("");

    try {
      const data = await apiRequest("/feed");
      setPosts(data.posts || []);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!token) return;
    refreshFeed();
  }, [token]);

  async function login(event) {
    event.preventDefault();
    setLoading(true);
    setMessage("");

    try {
      const formData = new URLSearchParams();
      formData.set("username", email);
      formData.set("password", password);

      const response = await fetch(`${API_URL}/auth/jwt/login`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: formData,
      });

      if (!response.ok) {
        throw new Error(await readApiError(response));
      }

      const auth = await response.json();
      const currentUser = await loadCurrentUser(auth.access_token);
      saveAuth(auth.access_token, currentUser);
      setPassword("");
      setMessage("");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function signup() {
    setLoading(true);
    setMessage("");

    try {
      const response = await fetch(`${API_URL}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        throw new Error(await readApiError(response));
      }

      setMessage("Account created. Log in with your email and password.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function uploadPost(event) {
    event.preventDefault();
    if (!file) {
      setMessage("Choose an image or video first.");
      return;
    }

    setLoading(true);
    setMessage("");

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("caption", caption);

      const uploadedPost = await apiRequest("/upload", {
        method: "POST",
        body: formData,
      });

      setPosts((currentPosts) => [
        uploadedPost,
        ...currentPosts.filter((post) => post.id !== uploadedPost.id),
      ]);
      setCaption("");
      setFile(null);
      setView("feed");
      setMessage("Post uploaded successfully.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function deletePost(postId) {
    setLoading(true);
    setMessage("");

    try {
      await apiRequest(`/posts/${postId}`, { method: "DELETE" });
      setPosts((currentPosts) => currentPosts.filter((post) => post.id !== postId));
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  function logout() {
    setToken(null);
    setUser(null);
    setPosts([]);
    setPassword("");
    localStorage.removeItem(AUTH_STORAGE_KEY);
    localStorage.removeItem("lumashare_demo_auth");
  }

  if (!user) {
    return (
      <main className="auth-page">
        <section className="hero-panel">
          <p className="eyebrow">Photo and video sharing</p>
          <h1>LumaShare</h1>
          <p>Upload photos and videos, write captions, and browse posts from real backend accounts.</p>
        </section>

        <form className="auth-card" onSubmit={login}>
          <h2>Welcome back</h2>
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Your password"
              required
            />
          </label>

          {message && <p className="message">{message}</p>}

          <div className="button-row">
            <button type="submit" disabled={loading}>
              Log in
            </button>
            <button type="button" className="secondary" onClick={signup} disabled={loading}>
              Sign up
            </button>
          </div>
        </form>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div>
          <h1>LumaShare</h1>
          <p>{user.email}</p>
        </div>
        <nav>
          <button className={view === "feed" ? "active" : ""} onClick={() => setView("feed")}>
            Feed
          </button>
          <button className={view === "upload" ? "active" : ""} onClick={() => setView("upload")}>
            Upload
          </button>
        </nav>
        <button className="ghost" onClick={logout}>
          Log out
        </button>
      </aside>

      <section className="content">
        <header className="topbar">
          <div>
            <p className="eyebrow">{view === "feed" ? "Latest posts" : "Create"}</p>
            <h2>{view === "feed" ? "Feed" : "Share a new post"}</h2>
          </div>
          {view === "feed" && (
            <button className="secondary" onClick={refreshFeed} disabled={loading}>
              Refresh
            </button>
          )}
        </header>

        {message && <p className="message">{message}</p>}

        {view === "upload" ? (
          <form className="upload-card" onSubmit={uploadPost}>
            <label>
              Media
              <input
                type="file"
                accept="image/png,image/jpeg,video/mp4,video/webm,video/quicktime"
                onChange={(event) => setFile(event.target.files?.[0] || null)}
              />
            </label>
            <label>
              Caption
              <textarea
                value={caption}
                onChange={(event) => setCaption(event.target.value)}
                placeholder="Write something about this post..."
                maxLength={280}
              />
            </label>
            <button type="submit" disabled={loading}>
              Publish post
            </button>
          </form>
        ) : (
          <section className="feed-grid">
            {posts.length === 0 && !loading ? (
              <div className="empty-state">No posts yet. Upload the first photo or video.</div>
            ) : (
              posts.map((post) => (
                <article className="post-card" key={post.id}>
                  <header>
                    <div className="avatar">{initials(post.email)}</div>
                    <div>
                      <strong>{post.email}</strong>
                      <span>{formatDate(post.created_at)}</span>
                    </div>
                  </header>

                  {post.file_type === "image" ? (
                    <img src={post.url} alt={post.caption || post.file_name} />
                  ) : (
                    <video src={post.url} controls />
                  )}

                  {post.caption && <p>{post.caption}</p>}

                  {post.is_owner && (
                    <button className="danger" onClick={() => deletePost(post.id)} disabled={loading}>
                      Delete
                    </button>
                  )}
                </article>
              ))
            )}
          </section>
        )}
      </section>
    </main>
  );
}

export default App;
