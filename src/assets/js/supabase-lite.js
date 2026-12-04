(function (root) {
  "use strict";

  var SESSION_KEY = "ppr_supabase_session";

  function getConfig() {
    var cfg = root.PPR_CONFIG || {};
    var url = String(cfg.SUPABASE_URL || "").replace(/\/+$/, "");
    var key = String(cfg.SUPABASE_ANON_KEY || "").trim();
    return {
      url: url,
      key: key,
      configured: Boolean(url && key && url.indexOf("http") === 0)
    };
  }

  function readSession() {
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (_err) {
      return null;
    }
  }

  function writeSession(session) {
    try {
      if (!session) {
        localStorage.removeItem(SESSION_KEY);
      } else {
        localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      }
    } catch (_err) {
      // ignore storage errors
    }
  }

  function baseHeaders(token) {
    var cfg = getConfig();
    var headers = {
      apikey: cfg.key,
      "Content-Type": "application/json"
    };
    if (token) {
      headers.Authorization = "Bearer " + token;
    } else if (cfg.key) {
      headers.Authorization = "Bearer " + cfg.key;
    }
    return headers;
  }

  async function parseResponse(res) {
    var text = await res.text();
    var data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch (_err) {
        data = { message: text };
      }
    }
    if (!res.ok) {
      var msg =
        (data && (data.msg || data.message || data.error_description || data.error || data.hint)) ||
        "Request failed with status " + res.status;
      var err = new Error(msg);
      err.status = res.status;
      err.details = data;
      throw err;
    }
    return data;
  }

  async function getValidAccessToken() {
    var session = readSession();
    if (!session || !session.access_token) return null;
    var nowSec = Math.floor(Date.now() / 1000);
    if (session.expires_at && session.expires_at - 30 <= nowSec && session.refresh_token) {
      try {
        var refreshed = await refreshSession(session.refresh_token);
        return refreshed ? refreshed.access_token : null;
      } catch (_err) {
        writeSession(null);
        return null;
      }
    }
    return session.access_token;
  }

  async function signInWithPassword(email, password) {
    var cfg = getConfig();
    if (!cfg.configured) {
      throw new Error("Supabase is not configured. Add SUPABASE_URL and SUPABASE_ANON_KEY in config.js.");
    }
    var res = await fetch(cfg.url + "/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: baseHeaders(null),
      body: JSON.stringify({ email: email, password: password })
    });
    var data = await parseResponse(res);
    var session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: data.expires_at || Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
      user: data.user || null
    };
    writeSession(session);
    return session;
  }

  async function refreshSession(refreshToken) {
    var cfg = getConfig();
    if (!cfg.configured || !refreshToken) return null;
    var res = await fetch(cfg.url + "/auth/v1/token?grant_type=refresh_token", {
      method: "POST",
      headers: baseHeaders(null),
      body: JSON.stringify({ refresh_token: refreshToken })
    });
    var data = await parseResponse(res);
    var session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: data.expires_at || Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
      user: data.user || null
    };
    writeSession(session);
    return session;
  }

  async function signOut() {
    var cfg = getConfig();
    var token = await getValidAccessToken();
    writeSession(null);
    if (cfg.configured && token) {
      try {
        await fetch(cfg.url + "/auth/v1/logout", {
          method: "POST",
          headers: baseHeaders(token)
        });
      } catch (_err) {
        // local session cleared
      }
    }
  }

  async function restSelect(table, queryStr, useAuth) {
    var cfg = getConfig();
    if (!cfg.configured) return [];
    var token = useAuth ? await getValidAccessToken() : null;
    var url = cfg.url + "/rest/v1/" + encodeURIComponent(table) + (queryStr ? "?" + queryStr : "");
    var res = await fetch(url, {
      method: "GET",
      headers: baseHeaders(token)
    });
    return parseResponse(res);
  }

  async function restInsert(table, payload, opts) {
    var cfg = getConfig();
    if (!cfg.configured) {
      throw new Error("Supabase is not configured. Add SUPABASE_URL and SUPABASE_ANON_KEY in config.js.");
    }
    var useAuth = Boolean(opts && opts.useAuth);
    var token = useAuth ? await getValidAccessToken() : null;
    var headers = baseHeaders(token);
    if (opts && opts.returnRepresentation) {
      headers.Prefer = "return=representation";
    } else {
      headers.Prefer = "return=minimal";
    }
    var res = await fetch(cfg.url + "/rest/v1/" + encodeURIComponent(table), {
      method: "POST",
      headers: headers,
      body: JSON.stringify(payload)
    });
    return parseResponse(res);
  }

  async function restUpdate(table, filterQuery, payload, opts) {
    var cfg = getConfig();
    if (!cfg.configured) {
      throw new Error("Supabase is not configured.");
    }
    var token = await getValidAccessToken();
    if (!token) {
      throw new Error("Authentication required.");
    }
    var headers = baseHeaders(token);
    headers.Prefer = opts && opts.returnRepresentation ? "return=representation" : "return=minimal";
    var res = await fetch(cfg.url + "/rest/v1/" + encodeURIComponent(table) + "?" + filterQuery, {
      method: "PATCH",
      headers: headers,
      body: JSON.stringify(payload)
    });
    return parseResponse(res);
  }

  async function restDelete(table, filterQuery) {
    var cfg = getConfig();
    if (!cfg.configured) {
      throw new Error("Supabase is not configured.");
    }
    var token = await getValidAccessToken();
    if (!token) {
      throw new Error("Authentication required.");
    }
    var res = await fetch(cfg.url + "/rest/v1/" + encodeURIComponent(table) + "?" + filterQuery, {
      method: "DELETE",
      headers: baseHeaders(token)
    });
    return parseResponse(res);
  }

  async function storageUpload(bucket, path, file, useAuth) {
    var cfg = getConfig();
    if (!cfg.configured) {
      throw new Error("Supabase is not configured. Add SUPABASE_URL and SUPABASE_ANON_KEY in config.js.");
    }
    var token = useAuth ? await getValidAccessToken() : null;
    var headers = {
      apikey: cfg.key,
      Authorization: "Bearer " + (token || cfg.key),
      "Content-Type": file.type || "application/octet-stream",
      "x-upsert": "false"
    };
    var cleanPath = String(path).replace(/^\/+/, "");
    var res = await fetch(cfg.url + "/storage/v1/object/" + encodeURIComponent(bucket) + "/" + cleanPath, {
      method: "POST",
      headers: headers,
      body: file
    });
    await parseResponse(res);
    return cfg.url + "/storage/v1/object/public/" + encodeURIComponent(bucket) + "/" + cleanPath;
  }

  root.PPRSupabase = {
    getConfig: getConfig,
    readSession: readSession,
    getValidAccessToken: getValidAccessToken,
    signInWithPassword: signInWithPassword,
    signOut: signOut,
    restSelect: restSelect,
    restInsert: restInsert,
    restUpdate: restUpdate,
    restDelete: restDelete,
    storageUpload: storageUpload
  };
})(window);
