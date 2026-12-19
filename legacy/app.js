/**
 * ChessCoach VN — Bộ phân tích lối chơi & huấn luyện cờ vua từ Chess.com Public API
 * Thuần Vanilla JavaScript, không phụ thuộc thư viện ngoài.
 */

(function () {
  "use strict";

  const API_BASE = "https://api.chess.com/pub/player";
  const STORAGE_KEY_USERS = "chesscoach_vn_recent_users_v1";

  // Bộ nhớ đệm tránh gọi lại API khi người dùng chuyển tab lọc
  const archiveCache = new Map();

  const state = {
    username: "",
    profile: null,
    stats: null,
    allGames: [],
    analyzedMonthsLabel: "",
    selectedTimeClass: "all",
    ratedOnly: true,
    recentTableFilter: "all",
    filteredGames: [],
  };

  // Bản đồ tên Khai cuộc phổ biến sang tiếng Việt dễ hiểu
  const OPENING_FAMILIES = [
    { match: "Italian-Game", name: "Italian Game (Khai cuộc Ý)" },
    { match: "Ruy-Lopez", name: "Ruy Lopez (Khai cuộc Tây Ban Nha)" },
    { match: "Sicilian-Defense", name: "Sicilian Defense (Phòng thủ Sicilian)" },
    { match: "Caro-Kann-Defense", name: "Caro-Kann Defense (Phòng thủ Caro-Kann)" },
    { match: "French-Defense", name: "French Defense (Phòng thủ Pháp)" },
    { match: "Queens-Gambit-Declined", name: "Queen's Gambit Declined (Từ chối Gambit Hậu)" },
    { match: "Queens-Gambit-Accepted", name: "Queen's Gambit Accepted (Chấp nhận Gambit Hậu)" },
    { match: "Queens-Gambit", name: "Queen's Gambit (Gambit Hậu)" },
    { match: "Slav-Defense", name: "Slav Defense (Phòng thủ Slav)" },
    { match: "Semi-Slav-Defense", name: "Semi-Slav Defense (Bán Slav)" },
    { match: "London-System", name: "London System (Hệ thống London)" },
    { match: "Kings-Indian-Defense", name: "King's Indian Defense (Phòng thủ Ấn Độ Vua)" },
    { match: "Kings-Indian-Attack", name: "King's Indian Attack (Tấn công Ấn Độ Vua)" },
    { match: "Nimzo-Indian-Defense", name: "Nimzo-Indian Defense (Ấn Độ Nimzo)" },
    { match: "Queens-Indian-Defense", name: "Queen's Indian Defense (Ấn Độ Hậu)" },
    { match: "Grunfeld-Defense", name: "Grünfeld Defense (Phòng thủ Grünfeld)" },
    { match: "Scandinavian-Defense", name: "Scandinavian Defense (Phòng thủ Bắc Âu)" },
    { match: "Scotch-Game", name: "Scotch Game (Khai cuộc Scotland)" },
    { match: "Vienna-Game", name: "Vienna Game (Khai cuộc Viên)" },
    { match: "English-Opening", name: "English Opening (Khai cuộc Anh)" },
    { match: "Reti-Opening", name: "Réti Opening (Khai cuộc Réti)" },
    { match: "Catalan-Opening", name: "Catalan Opening (Khai cuộc Catalan)" },
    { match: "Petrovs-Defense", name: "Petrov's Defense (Phòng thủ Nga / Petrov)" },
    { match: "Four-Knights-Game", name: "Four Knights Game (Khai cuộc Tứ Mã)" },
    { match: "Philidor-Defense", name: "Philidor Defense (Phòng thủ Philidor)" },
    { match: "Pirc-Defense", name: "Pirc Defense (Phòng thủ Pirc)" },
    { match: "Modern-Defense", name: "Modern Defense (Phòng thủ Hiện đại)" },
    { match: "Alekhines-Defense", name: "Alekhine's Defense (Phòng thủ Alekhine)" },
    { match: "Dutch-Defense", name: "Dutch Defense (Phòng thủ Hà Lan)" },
    { match: "Kings-Gambit", name: "King's Gambit (Gambit Vua)" },
    { match: "Bishops-Opening", name: "Bishop's Opening (Khai cuộc Tượng)" },
    { match: "Evans-Gambit", name: "Evans Gambit (Gambit Evans)" },
    { match: "Smith-Morra-Gambit", name: "Smith-Morra Gambit" },
    { match: "Stafford-Gambit", name: "Stafford Gambit" },
    { match: "Englund-Gambit", name: "Englund Gambit" },
    { match: "Benoni-Defense", name: "Benoni Defense (Phòng thủ Benoni)" },
    { match: "Budapest-Gambit", name: "Budapest Gambit" },
    { match: "Trompowsky-Attack", name: "Trompowsky Attack" },
    { match: "Torre-Attack", name: "Torre Attack" },
    { match: "Colle-System", name: "Colle System (Hệ thống Colle)" },
    { match: "Queens-Pawn-Opening", name: "Queen's Pawn Opening (Khai cuộc Tốt Hậu)" },
    { match: "Kings-Pawn-Opening", name: "King's Pawn Opening (Khai cuộc Tốt Vua)" },
    { match: "Center-Game", name: "Center Game (Khai cuộc Trung tâm)" },
    { match: "Russian-Game", name: "Russian Game (Phòng thủ Nga)" },
    { match: "Wayward-Queen-Attack", name: "Wayward Queen Attack (Ra Hậu sớm)" },
    { match: "Giuoco-Piano", name: "Giuoco Piano (Khai cuộc Ý tĩnh)" },
    { match: "Two-Knights-Defense", name: "Two Knights Defense (Phòng thủ Hai Mã)" },
  ];

  const TIME_CLASS_NAMES = {
    all: "Tất cả",
    rapid: "Rapid",
    blitz: "Blitz",
    bullet: "Bullet",
    daily: "Daily",
  };

  const LOSS_REASON_LABELS = {
    checkmated: "Bị chiếu hết (Checkmated)",
    resigned: "Đầu hàng (Resigned)",
    timeout: "Hết thời gian (Timeout)",
    abandoned: "Rời trận / Mất kết nối",
    lose: "Thua cuộc khác",
  };

  const WIN_REASON_LABELS = {
    checkmated: "Chiếu hết đối thủ",
    resigned: "Đối thủ đầu hàng",
    timeout: "Đối thủ hết giờ",
    abandoned: "Đối thủ rời trận",
  };

  const DRAW_CODES = new Set([
    "agreed",
    "repetition",
    "stalemate",
    "insufficient",
    "50move",
    "timevsinsufficient",
  ]);

  // DOM References
  const dom = {
    searchForm: document.getElementById("searchForm"),
    usernameInput: document.getElementById("usernameInput"),
    monthsSelect: document.getElementById("monthsSelect"),
    analyzeBtn: document.getElementById("analyzeBtn"),
    savedUsersBar: document.getElementById("savedUsersBar"),

    welcomeState: document.getElementById("welcomeState"),
    loadingState: document.getElementById("loadingState"),
    loadingText: document.getElementById("loadingText"),
    loadingBarFill: document.getElementById("loadingBarFill"),
    errorState: document.getElementById("errorState"),
    errorMessage: document.getElementById("errorMessage"),
    dashboardContent: document.getElementById("dashboardContent"),
    emptyFilterNotice: document.getElementById("emptyFilterNotice"),
    analyticsBody: document.getElementById("analyticsBody"),

    playerAvatar: document.getElementById("playerAvatar"),
    playerTitle: document.getElementById("playerTitle"),
    playerName: document.getElementById("playerName"),
    playerUsernameLink: document.getElementById("playerUsernameLink"),
    playerMeta: document.getElementById("playerMeta"),
    ratingCardsGrid: document.getElementById("ratingCardsGrid"),

    timeClassTabs: document.getElementById("timeClassTabs"),
    ratedOnlyToggle: document.getElementById("ratedOnlyToggle"),

    kpiTotalGames: document.getElementById("kpiTotalGames"),
    kpiTotalSub: document.getElementById("kpiTotalSub"),
    kpiWinRate: document.getElementById("kpiWinRate"),
    kpiWDLBar: document.getElementById("kpiWDLBar"),
    kpiWDLText: document.getElementById("kpiWDLText"),
    kpiColorSplit: document.getElementById("kpiColorSplit"),
    kpiColorSub: document.getElementById("kpiColorSub"),
    kpiAccuracy: document.getElementById("kpiAccuracy"),
    kpiAccuracySub: document.getElementById("kpiAccuracySub"),

    archetypeBadge: document.getElementById("archetypeBadge"),
    archetypeTitle: document.getElementById("archetypeTitle"),
    archetypeDesc: document.getElementById("archetypeDesc"),
    radarChartContainer: document.getElementById("radarChartContainer"),
    styleMetricsList: document.getElementById("styleMetricsList"),

    chartTimeClassBadge: document.getElementById("chartTimeClassBadge"),
    ratingDeltaBadge: document.getElementById("ratingDeltaBadge"),
    eloChartContainer: document.getElementById("eloChartContainer"),
    eloChartTooltip: document.getElementById("eloChartTooltip"),
    phaseCardsContainer: document.getElementById("phaseCardsContainer"),
    phaseInsightBox: document.getElementById("phaseInsightBox"),

    whiteOpeningsList: document.getElementById("whiteOpeningsList"),
    blackOpeningsList: document.getElementById("blackOpeningsList"),

    lossReasonsList: document.getElementById("lossReasonsList"),
    winReasonsList: document.getElementById("winReasonsList"),
    psychologyInsights: document.getElementById("psychologyInsights"),
    timeOfDayGrid: document.getElementById("timeOfDayGrid"),

    strengthsList: document.getElementById("strengthsList"),
    weaknessesList: document.getElementById("weaknessesList"),
    roadmapBracketTag: document.getElementById("roadmapBracketTag"),
    trainingRoadmapGrid: document.getElementById("trainingRoadmapGrid"),

    recentGamesFilter: document.getElementById("recentGamesFilter"),
    recentGamesBody: document.getElementById("recentGamesBody"),
  };

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function pct(part, total) {
    if (!total) return 0;
    return (part / total) * 100;
  }

  function formatPct(num) {
    return `${Math.round(num)}%`;
  }

  // Lưu lịch sử username đã tra cứu vào localStorage
  function getSavedUsers() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_USERS);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(0, 5) : [];
    } catch {
      return [];
    }
  }

  function saveRecentUser(username) {
    try {
      const existing = getSavedUsers().filter(
        (u) => u.toLowerCase() !== username.toLowerCase()
      );
      existing.unshift(username);
      localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(existing.slice(0, 5)));
      renderSavedUsersBar();
    } catch {
      // Ignore storage errors in private mode
    }
  }

  function renderSavedUsersBar() {
    const users = getSavedUsers();
    if (!users.length) {
      dom.savedUsersBar.innerHTML = "";
      return;
    }
    const chips = users
      .map(
        (u) =>
          `<button type="button" class="chip saved-user-chip" data-username="${escapeHtml(
            u
          )}">${escapeHtml(u)}</button>`
      )
      .join("");
    dom.savedUsersBar.innerHTML = `<span class="quick-label">Gần đây:</span>${chips}`;
  }

  // Giao tiếp Chess.com Public API
  async function fetchJson(url) {
    const res = await fetch(url);
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return res.json();
  }

  function setLoadingProgress(percent, message) {
    dom.loadingBarFill.style.width = `${clamp(percent, 5, 100)}%`;
    dom.loadingText.textContent = message;
  }

  function showSection(mode) {
    dom.welcomeState.classList.toggle("hidden", mode !== "welcome");
    dom.loadingState.classList.toggle("hidden", mode !== "loading");
    dom.errorState.classList.toggle("hidden", mode !== "error");
    dom.dashboardContent.classList.toggle("hidden", mode !== "dashboard");
  }

  // Chuẩn hóa tên Khai cuộc từ ECOUrl hoặc PGN
  function extractOpeningInfo(rawGame, pgn) {
    let ecoUrl = rawGame.eco || "";
    if (!ecoUrl && pgn) {
      const matchUrl = pgn.match(/\[ECOUrl\s+"([^"]+)"\]/);
      if (matchUrl) ecoUrl = matchUrl[1];
    }

    let ecoCode = "";
    if (pgn) {
      const matchEco = pgn.match(/\[ECO\s+"([^"]+)"\]/);
      if (matchEco) ecoCode = matchEco[1];
    }

    if (ecoUrl && ecoUrl.includes("/openings/")) {
      const slug = decodeURIComponent(ecoUrl.split("/openings/")[1] || "").replace(/\/$/, "");
      for (const fam of OPENING_FAMILIES) {
        if (slug.startsWith(fam.match)) {
          return { family: fam.name, ecoCode };
        }
      }

      // Làm sạch biến thể dài (cắt từ đoạn bắt đầu bằng số nước đi như -2... hoặc -3.Nf3)
      const cleanedSlug = slug.split(/-\d+\./)[0].split(/-\d+\.+/)[0];
      const words = cleanedSlug.split("-").filter(Boolean).slice(0, 4);
      if (words.length) {
        return { family: words.join(" "), ecoCode };
      }
    }

    if (pgn) {
      const matchOpening = pgn.match(/\[Opening\s+"([^"]+)"\]/);
      if (matchOpening && matchOpening[1] !== "?") {
        return { family: matchOpening[1].split(":")[0].trim(), ecoCode };
      }
    }

    return { family: ecoCode ? `Khai cuộc ${ecoCode}` : "Khai cuộc tự do", ecoCode };
  }

  // Phân tích số nước đi & áp lực thời gian từ PGN
  function parsePgnMetrics(pgn, isWhite, timeControl, timeClass) {
    if (!pgn) {
      return { moveCount: 0, hadTimeTrouble: false };
    }

    // Tách phần nước đi (bỏ các dòng thẻ [Header "..."])
    const body = pgn.replace(/^\[[^\]]*\]\s*$/gm, "").trim();

    // Đọc đồng hồ [%clk H:MM:SS] cho từng nửa nước đi (chẵn = Trắng, lẻ = Đen)
    let hadTimeTrouble = false;
    if (timeClass === "rapid" || timeClass === "blitz" || timeClass === "bullet") {
      const baseSec = parseInt(String(timeControl || "0").split("+")[0], 10) || 0;
      if (baseSec >= 60) {
        const thresholdSec = Math.min(30, Math.max(8, baseSec * 0.1));
        const clkRegex = /\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/g;
        let idx = 0;
        let minClock = Infinity;
        let playerSamples = 0;
        let m;
        while ((m = clkRegex.exec(body)) !== null) {
          const belongsToWhite = idx % 2 === 0;
          if (belongsToWhite === isWhite) {
            const secs =
              parseInt(m[1], 10) * 3600 +
              parseInt(m[2], 10) * 60 +
              parseFloat(m[3]);
            if (secs < minClock) minClock = secs;
            playerSamples++;
          }
          idx++;
        }
        if (playerSamples >= 10 && minClock <= thresholdSec) {
          hadTimeTrouble = true;
        }
      }
    }

    // Xóa comment {...} và nhánh phụ (...) để đếm số nước chính xác
    const stripped = body
      .replace(/\{[^}]*\}/g, " ")
      .replace(/\([^)]*\)/g, " ")
      .replace(/\b(1-0|0-1|1\/2-1\/2|\*)\s*$/, " ");

    let maxMoveNum = 0;
    const moveNumRegex = /(\d+)\.\s*(?!\.\.)/g;
    let nm;
    while ((nm = moveNumRegex.exec(stripped)) !== null) {
      const n = parseInt(nm[1], 10);
      if (n > maxMoveNum) maxMoveNum = n;
    }

    return { moveCount: maxMoveNum, hadTimeTrouble };
  }

  // Biến đổi 1 game từ Chess.com sang bản ghi chuẩn hóa
  function normalizeGame(rawGame, lowerUser) {
    if (!rawGame || rawGame.rules !== "chess") return null;

    const whiteUser = (rawGame.white?.username || "").toLowerCase();
    const blackUser = (rawGame.black?.username || "").toLowerCase();
    if (whiteUser !== lowerUser && blackUser !== lowerUser) return null;

    const isWhite = whiteUser === lowerUser;
    const playerSide = isWhite ? "white" : "black";
    const playerObj = isWhite ? rawGame.white : rawGame.black;
    const oppObj = isWhite ? rawGame.black : rawGame.white;

    const rawResult = playerObj?.result || "";
    let outcome = "loss";
    if (rawResult === "win") {
      outcome = "win";
    } else if (DRAW_CODES.has(rawResult)) {
      outcome = "draw";
    }

    const howLost = outcome === "loss" ? rawResult || "lose" : null;
    const howWon = outcome === "win" ? oppObj?.result || "resigned" : null;

    const pgn = rawGame.pgn || "";
    const { family: opening, ecoCode } = extractOpeningInfo(rawGame, pgn);
    const { moveCount, hadTimeTrouble } = parsePgnMetrics(
      pgn,
      isWhite,
      rawGame.time_control,
      rawGame.time_class
    );

    const accuracy =
      rawGame.accuracies &&
      typeof rawGame.accuracies[playerSide] === "number"
        ? rawGame.accuracies[playerSide]
        : null;

    const endTimeMs = (rawGame.end_time || 0) * 1000;
    const localHour = endTimeMs ? new Date(endTimeMs).getHours() : 12;

    return {
      url: rawGame.url || "#",
      endTimeMs,
      localHour,
      timeClass: rawGame.time_class || "rapid",
      timeControl: rawGame.time_control || "",
      rated: Boolean(rawGame.rated),
      color: playerSide,
      playerRating: Number(playerObj?.rating) || 0,
      oppUsername: oppObj?.username || "Ẩn danh",
      oppRating: Number(oppObj?.rating) || 0,
      outcome,
      rawResult,
      howLost,
      howWon,
      opening,
      ecoCode,
      moveCount,
      hadTimeTrouble,
      accuracy,
    };
  }

  // Luồng tải chính khi người dùng tìm kiếm
  async function loadPlayerAnalysis(rawUsername, monthsCount) {
    const cleanUser = rawUsername.trim().toLowerCase();
    if (!cleanUser) return;

    dom.analyzeBtn.disabled = true;
    showSection("loading");
    setLoadingProgress(12, `Đang tìm hồ sơ kỳ thủ @${cleanUser}...`);

    try {
      const [profile, stats, archivesData] = await Promise.all([
        fetchJson(`${API_BASE}/${encodeURIComponent(cleanUser)}`),
        fetchJson(`${API_BASE}/${encodeURIComponent(cleanUser)}/stats`),
        fetchJson(`${API_BASE}/${encodeURIComponent(cleanUser)}/games/archives`),
      ]);

      const archiveUrls = Array.isArray(archivesData.archives)
        ? archivesData.archives
        : [];
      const selectedArchives = archiveUrls.slice(-monthsCount);

      const collectedGames = [];
      for (let i = 0; i < selectedArchives.length; i++) {
        const archiveUrl = selectedArchives[i];
        const parts = archiveUrl.split("/");
        const ym = `${parts[parts.length - 1]}/${parts[parts.length - 2]}`;
        const progress = 25 + ((i + 1) / Math.max(1, selectedArchives.length)) * 68;
        setLoadingProgress(
          progress,
          `Đang tải lịch sử ván đấu tháng ${ym} (${i + 1}/${selectedArchives.length})...`
        );

        let monthData = archiveCache.get(archiveUrl);
        if (!monthData) {
          monthData = await fetchJson(archiveUrl);
          archiveCache.set(archiveUrl, monthData);
        }

        if (Array.isArray(monthData.games)) {
          for (const g of monthData.games) {
            const parsed = normalizeGame(g, cleanUser);
            if (parsed) collectedGames.push(parsed);
          }
        }
      }

      collectedGames.sort((a, b) => a.endTimeMs - b.endTimeMs);

      let monthsLabel = "";
      if (selectedArchives.length > 0) {
        const firstParts = selectedArchives[0].split("/");
        const lastParts = selectedArchives[selectedArchives.length - 1].split("/");
        const startStr = `${firstParts[firstParts.length - 1]}/${firstParts[firstParts.length - 2]}`;
        const endStr = `${lastParts[lastParts.length - 1]}/${lastParts[lastParts.length - 2]}`;
        monthsLabel = startStr === endStr ? `Tháng ${startStr}` : `${startStr} – ${endStr}`;
      }

      state.username = profile.username || cleanUser;
      state.profile = profile;
      state.stats = stats;
      state.allGames = collectedGames;
      state.analyzedMonthsLabel = monthsLabel;

      saveRecentUser(state.username);
      setLoadingProgress(100, "Hoàn tất phân tích!");

      renderProfileBanner();
      applyFiltersAndRender();
      showSection("dashboard");
    } catch (err) {
      showSection("error");
      if (err && err.status === 404) {
        dom.errorMessage.textContent = `Không tìm thấy tài khoản Chess.com "${rawUsername}". Bạn hãy kiểm tra lại tên người dùng (username) nhé!`;
      } else {
        dom.errorMessage.textContent =
          "Không thể kết nối tới máy chủ Chess.com lúc này. Vui lòng kiểm tra kết nối mạng và thử lại sau ít giây.";
      }
    } finally {
      dom.analyzeBtn.disabled = false;
    }
  }

  // Hiển thị thông tin hồ sơ & thẻ Elo hiện tại
  function renderProfileBanner() {
    const p = state.profile;
    const s = state.stats || {};

    const fallbackAvatar =
      "data:image/svg+xml;utf8," +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#1a2335"/><text x="50%" y="56%" text-anchor="middle" font-size="38" fill="#81b64c">♞</text></svg>`
      );
    dom.playerAvatar.src = p.avatar || fallbackAvatar;

    if (p.title) {
      dom.playerTitle.textContent = p.title;
      dom.playerTitle.classList.remove("hidden");
    } else {
      dom.playerTitle.classList.add("hidden");
    }

    const displayUser = p.username || state.username;
    dom.playerName.textContent = p.name || displayUser;
    dom.playerUsernameLink.textContent = `@${displayUser} ↗`;
    dom.playerUsernameLink.href = p.url || `https://www.chess.com/member/${displayUser}`;

    const joinedDate = p.joined
      ? new Date(p.joined * 1000).toLocaleDateString("vi-VN", {
          month: "2-digit",
          year: "numeric",
        })
      : "";
    const metaBits = [];
    if (joinedDate) metaBits.push(`Tham gia từ ${joinedDate}`);
    if (state.analyzedMonthsLabel) {
      metaBits.push(`Dữ liệu phân tích: ${state.analyzedMonthsLabel}`);
    }
    dom.playerMeta.textContent = metaBits.join(" • ");

    const modes = [
      { key: "chess_rapid", label: "⏱ Rapid", elo: s.chess_rapid?.last?.rating, peak: s.chess_rapid?.best?.rating },
      { key: "chess_blitz", label: "⚡ Blitz", elo: s.chess_blitz?.last?.rating, peak: s.chess_blitz?.best?.rating },
      { key: "chess_bullet", label: "🚀 Bullet", elo: s.chess_bullet?.last?.rating, peak: s.chess_bullet?.best?.rating },
      { key: "tactics", label: "🧩 Giải đố", elo: s.tactics?.highest?.rating, peak: null },
    ];

    dom.ratingCardsGrid.innerHTML = modes
      .filter((m) => m.elo)
      .map(
        (m) => `
        <div class="rating-pill">
          <div class="rating-pill-label">${m.label}</div>
          <div class="rating-pill-elo">${m.elo}</div>
          <div class="rating-pill-peak">${
            m.peak ? `Đỉnh: ${m.peak}` : "Đỉnh cao nhất"
          }</div>
        </div>
      `
      )
      .join("");
  }

  // Áp dụng bộ lọc thể thức & Rated, tính toán toàn bộ chỉ số
  function applyFiltersAndRender() {
    const filtered = state.allGames.filter((g) => {
      if (state.ratedOnly && !g.rated) return false;
      if (state.selectedTimeClass !== "all" && g.timeClass !== state.selectedTimeClass) {
        return false;
      }
      return true;
    });

    state.filteredGames = filtered;

    if (filtered.length === 0) {
      dom.emptyFilterNotice.classList.remove("hidden");
      dom.analyticsBody.classList.add("hidden");
      return;
    }

    dom.emptyFilterNotice.classList.add("hidden");
    dom.analyticsBody.classList.remove("hidden");

    const metrics = computeComprehensiveMetrics(filtered);

    renderKpis(metrics);
    renderPlaystyleRadar(metrics);
    renderEloChartAndPhases(filtered, metrics);
    renderOpenings(metrics);
    renderTerminationsAndPsychology(metrics);
    renderCoachingPlan(metrics);
    renderRecentGamesTable();
  }

  // Trái tim thống kê & chẩn đoán lối chơi
  function computeComprehensiveMetrics(games) {
    const total = games.length;
    let wins = 0;
    let draws = 0;
    let losses = 0;

    const colorStats = {
      white: { total: 0, wins: 0, draws: 0, losses: 0 },
      black: { total: 0, wins: 0, draws: 0, losses: 0 },
    };

    const accList = [];
    const phases = {
      short: { label: "Khai cuộc (< 20 nước)", total: 0, wins: 0, draws: 0, losses: 0 },
      mid: { label: "Trung cuộc (20 – 39 nước)", total: 0, wins: 0, draws: 0, losses: 0 },
      end: { label: "Cờ tàn (≥ 40 nước)", total: 0, wins: 0, draws: 0, losses: 0 },
    };

    const openingsByColor = {
      white: new Map(),
      black: new Map(),
    };

    const lossReasons = {};
    const winReasons = {};

    let timeTroubleGames = 0;
    let liveTimedGames = 0;

    let upsetWins = 0;
    let higherOppGames = 0;

    // Tilt tracking (hiệu suất ngay sau khi vừa thua >= 2 ván liên tiếp)
    let consecutiveLosses = 0;
    let maxLoseStreak = 0;
    let currentWinStreak = 0;
    let maxWinStreak = 0;
    let postTiltGames = 0;
    let postTiltWins = 0;

    // Time of Day buckets
    const tod = {
      morning: { label: "Sáng (6h–12h)", total: 0, wins: 0 },
      afternoon: { label: "Chiều (12h–18h)", total: 0, wins: 0 },
      evening: { label: "Tối (18h–23h)", total: 0, wins: 0 },
      night: { label: "Khuya (23h–6h)", total: 0, wins: 0 },
    };

    for (const g of games) {
      // Check post-tilt BEFORE updating streak for current game
      if (consecutiveLosses >= 2) {
        postTiltGames++;
        if (g.outcome === "win") postTiltWins++;
      }

      if (g.outcome === "win") {
        wins++;
        currentWinStreak++;
        if (currentWinStreak > maxWinStreak) maxWinStreak = currentWinStreak;
        consecutiveLosses = 0;
        const r = WIN_REASON_LABELS[g.howWon] ? g.howWon : "resigned";
        winReasons[r] = (winReasons[r] || 0) + 1;
      } else if (g.outcome === "draw") {
        draws++;
        currentWinStreak = 0;
        consecutiveLosses = 0;
      } else {
        losses++;
        currentWinStreak = 0;
        consecutiveLosses++;
        if (consecutiveLosses > maxLoseStreak) maxLoseStreak = consecutiveLosses;
        const r = LOSS_REASON_LABELS[g.howLost] ? g.howLost : "lose";
        lossReasons[r] = (lossReasons[r] || 0) + 1;
      }

      // Color split
      const cs = colorStats[g.color];
      cs.total++;
      if (g.outcome === "win") cs.wins++;
      else if (g.outcome === "draw") cs.draws++;
      else cs.losses++;

      // Accuracy
      if (typeof g.accuracy === "number") accList.push(g.accuracy);

      // Game phase
      if (g.moveCount > 0 && g.moveCount < 20) {
        phases.short.total++;
        if (g.outcome === "win") phases.short.wins++;
        else if (g.outcome === "draw") phases.short.draws++;
        else phases.short.losses++;
      } else if (g.moveCount >= 20 && g.moveCount < 40) {
        phases.mid.total++;
        if (g.outcome === "win") phases.mid.wins++;
        else if (g.outcome === "draw") phases.mid.draws++;
        else phases.mid.losses++;
      } else if (g.moveCount >= 40) {
        phases.end.total++;
        if (g.outcome === "win") phases.end.wins++;
        else if (g.outcome === "draw") phases.end.draws++;
        else phases.end.losses++;
      }

      // Openings
      const oMap = openingsByColor[g.color];
      if (!oMap.has(g.opening)) {
        oMap.set(g.opening, { name: g.opening, total: 0, wins: 0, draws: 0, losses: 0 });
      }
      const oEntry = oMap.get(g.opening);
      oEntry.total++;
      if (g.outcome === "win") oEntry.wins++;
      else if (g.outcome === "draw") oEntry.draws++;
      else oEntry.losses++;

      // Time trouble
      if (g.timeClass === "rapid" || g.timeClass === "blitz" || g.timeClass === "bullet") {
        liveTimedGames++;
        if (g.hadTimeTrouble || g.howLost === "timeout") {
          timeTroubleGames++;
        }
      }

      // Upset vs higher rated
      if (g.oppRating >= g.playerRating + 25) {
        higherOppGames++;
        if (g.outcome === "win") upsetWins++;
      }

      // Time of Day
      const h = g.localHour;
      const bucket =
        h >= 6 && h < 12
          ? tod.morning
          : h >= 12 && h < 18
          ? tod.afternoon
          : h >= 18 && h < 23
          ? tod.evening
          : tod.night;
      bucket.total++;
      if (g.outcome === "win") bucket.wins++;
    }

    const winRate = pct(wins, total);
    const drawRate = pct(draws, total);
    const lossRate = pct(losses, total);
    const whiteWinRate = pct(colorStats.white.wins, colorStats.white.total);
    const blackWinRate = pct(colorStats.black.wins, colorStats.black.total);
    const avgAccuracy = accList.length
      ? accList.reduce((a, b) => a + b, 0) / accList.length
      : null;

    const sortOpenings = (map) =>
      Array.from(map.values())
        .sort((a, b) => b.total - a.total)
        .map((item) => ({
          ...item,
          winRate: pct(item.wins, item.total),
          scoreRate: pct(item.wins + 0.5 * item.draws, item.total),
        }));

    const whiteOpenings = sortOpenings(openingsByColor.white);
    const blackOpenings = sortOpenings(openingsByColor.black);

    // Tính 5 trục Phong cách (0 - 100)
    const earlyLossRatio = pct(phases.short.losses, total); // càng thấp càng tốt
    const topOpenings = [...whiteOpenings.slice(0, 2), ...blackOpenings.slice(0, 2)];
    const topOpeningWinRate = topOpenings.length
      ? topOpenings.reduce((s, o) => s + o.scoreRate, 0) / topOpenings.length
      : 50;
    const openingScore = Math.round(
      clamp(52 + (topOpeningWinRate - 50) * 0.9 - earlyLossRatio * 0.85, 28, 97)
    );

    const checkmateWinShare = pct(winReasons.checkmated || 0, Math.max(1, wins));
    const upsetRate = higherOppGames >= 4 ? pct(upsetWins, higherOppGames) : winRate * 0.75;
    const attackScore = Math.round(
      clamp(38 + winRate * 0.55 + checkmateWinShare * 0.3 + upsetRate * 0.28, 30, 97)
    );

    const endgameScorePct =
      phases.end.total >= 3
        ? pct(phases.end.wins + 0.5 * phases.end.draws, phases.end.total)
        : pct(wins + 0.5 * draws, total);
    const resilienceScore = Math.round(
      clamp(35 + endgameScorePct * 0.78 + drawRate * 0.4, 28, 96)
    );

    const timeoutLossShare = pct(lossReasons.timeout || 0, Math.max(1, losses));
    const timeTroubleRate = pct(timeTroubleGames, Math.max(1, liveTimedGames));
    const timeScore = Math.round(
      clamp(92 - timeoutLossShare * 0.85 - timeTroubleRate * 0.45, 25, 97)
    );

    const postTiltWinRate = postTiltGames >= 3 ? pct(postTiltWins, postTiltGames) : winRate;
    const tiltDrop = Math.max(0, winRate - postTiltWinRate);
    const abandonShare = pct(lossReasons.abandoned || 0, Math.max(1, losses));
    const consistencyScore = Math.round(
      clamp(86 - tiltDrop * 0.95 - Math.max(0, maxLoseStreak - 3) * 3.5 - abandonShare * 0.6, 28, 96)
    );

    const radarAxes = [
      {
        key: "opening",
        label: "Khai cuộc",
        score: openingScore,
        hint: `Thua sớm <20 nước: ${formatPct(earlyLossRatio)}`,
      },
      {
        key: "attack",
        label: "Tấn công",
        score: attackScore,
        hint: `Tỷ lệ dứt điểm chiếu hết: ${formatPct(checkmateWinShare)} số trận thắng`,
      },
      {
        key: "endgame",
        label: "Cờ tàn & Thủ",
        score: resilienceScore,
        hint: `Điểm số ở ván ≥40 nước: ${formatPct(endgameScorePct)}`,
      },
      {
        key: "time",
        label: "Quản lý giờ",
        score: timeScore,
        hint: `Thua do hết giờ: ${formatPct(timeoutLossShare)} số trận thua`,
      },
      {
        key: "mental",
        label: "Tâm lý ổn định",
        score: consistencyScore,
        hint:
          postTiltGames >= 3
            ? `Thắng sau chuỗi thua: ${formatPct(postTiltWinRate)}`
            : `Chuỗi thắng cao nhất: ${maxWinStreak} ván`,
      },
    ];

    const archetype = determineArchetype(radarAxes, {
      winRate,
      checkmateWinShare,
      endgameScorePct,
      earlyLossRatio,
    });

    // Xác định Elo đại diện để điều chỉnh lộ trình luyện tập
    const latestGame = games[games.length - 1];
    const representativeElo = latestGame?.playerRating || 1000;

    return {
      total,
      wins,
      draws,
      losses,
      winRate,
      drawRate,
      lossRate,
      colorStats,
      whiteWinRate,
      blackWinRate,
      avgAccuracy,
      accCount: accList.length,
      phases,
      whiteOpenings,
      blackOpenings,
      lossReasons,
      winReasons,
      timeoutLossShare,
      timeTroubleRate,
      timeTroubleGames,
      liveTimedGames,
      maxWinStreak,
      maxLoseStreak,
      postTiltGames,
      postTiltWinRate,
      tiltDrop,
      tod,
      radarAxes,
      archetype,
      representativeElo,
      earlyLossRatio,
      upsetWins,
      higherOppGames,
    };
  }

  function determineArchetype(axes, extra) {
    const sorted = [...axes].sort((a, b) => b.score - a.score);
    const best = sorted[0];
    const spread = sorted[0].score - sorted[sorted.length - 1].score;

    if (spread <= 11 && sorted[0].score >= 62) {
      return {
        badge: "Phong cách Toàn diện",
        title: "Kỳ thủ Cân bằng & Thực dụng",
        desc: "Bạn duy trì sự đồng đều đáng nể từ khai cuộc, trung cuộc cho tới kiểm soát đồng hồ. Không dễ để đối thủ khai thác một lỗ hổng cố định trong lối chơi của bạn.",
      };
    }

    switch (best.key) {
      case "attack":
        return {
          badge: "Thiên hướng Tấn công",
          title: "Sát thủ Chiến thuật & Tấn công chủ động",
          desc: "Bạn ưa thích các thế trận đôi công sắc bén, luôn tìm kiếm cơ hội tạo đòn phối hợp và dứt điểm trực diện vào Vua đối phương.",
        };
      case "endgame":
        return {
          badge: "Bản lĩnh Cờ tàn",
          title: "Bậc thầy Bền bỉ & Cờ tàn",
          desc: "Càng kéo dài ván cờ sang giai đoạn 40+ nước, bạn càng tỏ ra nguy hiểm. Khả năng phòng thủ lì lợm và chuyển hóa ưu thế nhỏ là vũ khí mạnh nhất của bạn.",
        };
      case "opening":
        return {
          badge: "Chuẩn bị bài bản",
          title: "Chuyên gia Lý thuyết Khai cuộc",
          desc: "Bạn nắm vững cấu trúc khai cuộc quen thuộc, hiếm khi sập bẫy sớm và thường đạt thế trận thuận lợi ngay từ 15 nước đầu tiên.",
        };
      case "time":
        return {
          badge: "Phản xạ Tốc độ",
          title: "Bậc thầy Kiểm soát Thời gian",
          desc: "Bạn ra quyết định dứt khoát, hiếm khi rơi vào cảnh cạn kiệt giây cuối và thường xuyên gây áp lực ngược lên đồng hồ của đối thủ.",
        };
      default:
        return {
          badge: "Tâm lý Vững vàng",
          title: "Chiến binh Điềm tĩnh",
          desc: "Bạn giữ cái đầu lạnh ngay cả sau những ván thua đáng tiếc, hạn chế tối đa hội chứng 'cố gỡ' (Tilt) và giữ phong độ rất ổn định.",
        };
    }
  }

  // Render 4 ô KPI đầu trang
  function renderKpis(m) {
    dom.kpiTotalGames.textContent = m.total.toLocaleString("vi-VN");
    dom.kpiTotalSub.textContent = `Chuỗi thắng dài nhất: ${m.maxWinStreak} ván`;

    dom.kpiWinRate.textContent = `${m.winRate.toFixed(1)}%`;
    dom.kpiWDLBar.innerHTML = `
      <div class="bar-win" style="width:${m.winRate}%"></div>
      <div class="bar-draw" style="width:${m.drawRate}%"></div>
      <div class="bar-loss" style="width:${m.lossRate}%"></div>
    `;
    dom.kpiWDLText.textContent = `${m.wins} Thắng • ${m.draws} Hòa • ${m.losses} Thua`;

    const wTxt = m.colorStats.white.total ? `${Math.round(m.whiteWinRate)}%` : "—";
    const bTxt = m.colorStats.black.total ? `${Math.round(m.blackWinRate)}%` : "—";
    dom.kpiColorSplit.textContent = `⬜ ${wTxt}  |  ⬛ ${bTxt}`;
    const diff = m.whiteWinRate - m.blackWinRate;
    if (Math.abs(diff) < 4) {
      dom.kpiColorSub.textContent = "Hai màu quân rất cân bằng";
    } else if (diff > 0) {
      dom.kpiColorSub.textContent = `Quân Trắng nhỉnh hơn +${Math.round(diff)}% tỷ lệ thắng`;
    } else {
      dom.kpiColorSub.textContent = `Quân Đen ấn tượng: +${Math.round(Math.abs(diff))}% so với Trắng`;
    }

    if (m.avgAccuracy !== null) {
      dom.kpiAccuracy.textContent = `${m.avgAccuracy.toFixed(1)}%`;
      dom.kpiAccuracySub.textContent = `Tính trên ${m.accCount} ván đã chạy Game Review`;
    } else {
      dom.kpiAccuracy.textContent = "Chưa có";
      dom.kpiAccuracySub.textContent = "Hãy bấm Game Review trên Chess.com để có chỉ số này";
    }
  }

  // Render Biểu đồ Radar 5 trục bằng SVG sắc nét
  function renderPlaystyleRadar(m) {
    dom.archetypeBadge.textContent = m.archetype.badge;
    dom.archetypeTitle.textContent = m.archetype.title;
    dom.archetypeDesc.textContent = m.archetype.desc;

    const size = 250;
    const cx = size / 2;
    const cy = size / 2 + 6;
    const radius = 84;
    const axes = m.radarAxes;
    const count = axes.length;

    const angleFor = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / count;
    const pointAt = (i, rRatio) => {
      const a = angleFor(i);
      return [cx + radius * rRatio * Math.cos(a), cy + radius * rRatio * Math.sin(a)];
    };

    // Các vòng ngũ giác đồng tâm (25%, 50%, 75%, 100%)
    const ringsSvg = [0.25, 0.5, 0.75, 1]
      .map((level) => {
        const pts = axes
          .map((_, i) => pointAt(i, level).map((v) => v.toFixed(1)).join(","))
          .join(" ");
        return `<polygon points="${pts}" fill="none" stroke="rgba(148,163,184,0.18)" stroke-width="1" />`;
      })
      .join("");

    // Đường trục từ tâm
    const spokesSvg = axes
      .map((_, i) => {
        const [x, y] = pointAt(i, 1);
        return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(
          1
        )}" stroke="rgba(148,163,184,0.2)" stroke-width="1" />`;
      })
      .join("");

    // Đa giác điểm số thực tế
    const dataPts = axes.map((ax, i) => pointAt(i, ax.score / 100));
    const polyPointsStr = dataPts.map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" ");

    const dotsSvg = dataPts
      .map(
        ([x, y]) =>
          `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(
            1
          )}" r="4" fill="#9ad061" stroke="#0b0f17" stroke-width="1.5" />`
      )
      .join("");

    const labelsSvg = axes
      .map((ax, i) => {
        const [lx, ly] = pointAt(i, 1.24);
        return `<text x="${lx.toFixed(1)}" y="${ly.toFixed(
          1
        )}" fill="#cbd5e1" font-size="11" font-weight="600" text-anchor="middle" dominant-baseline="middle">${escapeHtml(
          ax.label
        )}</text>`;
      })
      .join("");

    dom.radarChartContainer.innerHTML = `
      <svg viewBox="0 0 ${size} ${size}" role="img" aria-label="Biểu đồ năng lực 5 chiều">
        ${ringsSvg}
        ${spokesSvg}
        <polygon points="${polyPointsStr}" fill="rgba(129, 182, 76, 0.28)" stroke="#9ad061" stroke-width="2.2" />
        ${dotsSvg}
        ${labelsSvg}
      </svg>
    `;

    dom.styleMetricsList.innerHTML = axes
      .map(
        (ax) => `
        <div class="metric-item">
          <div class="metric-row-top">
            <span>${escapeHtml(ax.label)}</span>
            <span class="accent-text">${ax.score}/100</span>
          </div>
          <div class="metric-track">
            <div class="metric-fill" style="width:${ax.score}%"></div>
          </div>
          <div class="metric-hint">${escapeHtml(ax.hint)}</div>
        </div>
      `
      )
      .join("");
  }

  // Render Biểu đồ Đường Elo tương tác + Thống kê Giai đoạn ván cờ
  function renderEloChartAndPhases(games, m) {
    // Nếu đang ở chế độ "Tất cả", chọn thể thức có nhiều ván nhất để đường Elo không bị trộn lẫn giữa Rapid và Bullet
    let chartMode = state.selectedTimeClass;
    if (chartMode === "all") {
      const counts = {};
      for (const g of games) {
        counts[g.timeClass] = (counts[g.timeClass] || 0) + 1;
      }
      chartMode = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || "rapid";
    }

    const modeGames = games.filter((g) => g.timeClass === chartMode && g.playerRating > 0);
    dom.chartTimeClassBadge.textContent = `${
      TIME_CLASS_NAMES[chartMode] || chartMode
    } • ${modeGames.length} ván`;

    if (modeGames.length < 2) {
      dom.ratingDeltaBadge.textContent = "Chưa đủ dữ liệu vẽ xu hướng";
      dom.ratingDeltaBadge.className = "pill-badge subtle";
      dom.eloChartContainer.innerHTML = `<div class="muted" style="padding:2.5rem 0;text-align:center;">Cần ít nhất 2 ván để hiển thị đường biểu diễn tiến bộ Elo.</div>`;
    } else {
      const startElo = modeGames[0].playerRating;
      const endElo = modeGames[modeGames.length - 1].playerRating;
      const delta = endElo - startElo;
      const sign = delta >= 0 ? "+" : "";
      dom.ratingDeltaBadge.textContent = `${sign}${delta} Elo (${startElo} → ${endElo})`;
      dom.ratingDeltaBadge.className =
        delta >= 0 ? "pill-badge" : "pill-badge negative";

      drawInteractiveEloSvg(modeGames);
    }

    // Giai đoạn ván cờ
    const phaseEntries = [m.phases.short, m.phases.mid, m.phases.end];
    dom.phaseCardsContainer.innerHTML = phaseEntries
      .map((ph) => {
        const wr = ph.total ? Math.round(pct(ph.wins, ph.total)) : 0;
        const colorCls = wr >= 52 ? "text-win" : wr <= 44 && ph.total >= 5 ? "text-loss" : "";
        return `
          <div class="phase-box">
            <div class="phase-title">${escapeHtml(ph.label)}</div>
            <div class="phase-winrate ${colorCls}">${ph.total ? `${wr}% thắng` : "—"}</div>
            <div class="phase-count">${ph.total} ván (${ph.wins}T - ${ph.draws}H - ${ph.losses}B)</div>
          </div>
        `;
      })
      .join("");

    // Lời nhận xét tự động cho giai đoạn
    const validPhases = phaseEntries.filter((p) => p.total >= 4);
    if (validPhases.length >= 2) {
      const sortedPh = [...validPhases].sort(
        (a, b) => pct(b.wins, b.total) - pct(a.wins, a.total)
      );
      const strongest = sortedPh[0];
      const weakest = sortedPh[sortedPh.length - 1];
      dom.phaseInsightBox.innerHTML = `💡 <strong>Nhận định giai đoạn:</strong> Bạn thi đấu hiệu quả nhất ở <strong>${escapeHtml(
        strongest.label
      )}</strong> (${Math.round(
        pct(strongest.wins, strongest.total)
      )}% thắng), nhưng tỷ lệ thắng giảm xuống <strong>${Math.round(
        pct(weakest.wins, weakest.total)
      )}%</strong> khi ván đấu kết thúc ở <strong>${escapeHtml(weakest.label)}</strong>.`;
    } else {
      dom.phaseInsightBox.innerHTML = `💡 <strong>Nhận định giai đoạn:</strong> Hãy chơi thêm ván hoặc mở rộng bộ lọc lên 6 – 12 tháng để so sánh rõ sự khác biệt giữa Trung cuộc và Cờ tàn.`;
    }
  }

  function drawInteractiveEloSvg(modeGames) {
    // Rút gọn mượt mà nếu số lượng ván quá lớn (> 160 điểm) nhưng giữ nguyên điểm đầu, cuối, đỉnh, đáy
    let points = modeGames;
    if (modeGames.length > 160) {
      const step = (modeGames.length - 1) / 159;
      const sampled = [];
      for (let i = 0; i < 160; i++) {
        sampled.push(modeGames[Math.round(i * step)]);
      }
      points = sampled;
    }

    const width = 560;
    const height = 195;
    const padL = 44;
    const padR = 14;
    const padT = 16;
    const padB = 26;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const ratings = points.map((g) => g.playerRating);
    const minR = Math.min(...ratings);
    const maxR = Math.max(...ratings);
    const spread = Math.max(40, maxR - minR);
    const yMin = Math.floor((minR - spread * 0.12) / 10) * 10;
    const yMax = Math.ceil((maxR + spread * 0.12) / 10) * 10;

    const xFor = (i) => padL + (i / (points.length - 1)) * plotW;
    const yFor = (r) => padT + plotH - ((r - yMin) / Math.max(1, yMax - yMin)) * plotH;

    const coords = points.map((g, i) => ({ x: xFor(i), y: yFor(g.playerRating), game: g }));
    const pathD = coords
      .map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
      .join(" ");
    const areaD = `${pathD} L${coords[coords.length - 1].x.toFixed(1)},${(
      padT + plotH
    ).toFixed(1)} L${coords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

    // 4 đường lưới ngang
    const gridLines = [0, 0.33, 0.66, 1]
      .map((t) => {
        const val = Math.round(yMin + t * (yMax - yMin));
        const y = yFor(val).toFixed(1);
        return `
          <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="rgba(148,163,184,0.13)" stroke-dasharray="3 3" />
          <text x="${padL - 7}" y="${y}" fill="#94a3b8" font-size="10.5" text-anchor="end" dominant-baseline="middle">${val}</text>
        `;
      })
      .join("");

    const firstDate = new Date(points[0].endTimeMs).toLocaleDateString("vi-VN");
    const lastDate = new Date(points[points.length - 1].endTimeMs).toLocaleDateString("vi-VN");

    dom.eloChartContainer.innerHTML = `
      <svg id="eloInteractiveSvg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Biểu đồ tiến bộ Elo">
        <defs>
          <linearGradient id="eloAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#81b64c" stop-opacity="0.38" />
            <stop offset="100%" stop-color="#81b64c" stop-opacity="0.0" />
          </linearGradient>
        </defs>
        ${gridLines}
        <path d="${areaD}" fill="url(#eloAreaGrad)" />
        <path d="${pathD}" fill="none" stroke="#9ad061" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" />
        <text x="${padL}" y="${height - 6}" fill="#94a3b8" font-size="10">${firstDate}</text>
        <text x="${width - padR}" y="${height - 6}" fill="#94a3b8" font-size="10" text-anchor="end">${lastDate}</text>
        <line id="eloHoverGuide" x1="0" y1="${padT}" x2="0" y2="${
      padT + plotH
    }" stroke="rgba(255,255,255,0.28)" stroke-width="1" visibility="hidden" />
        <circle id="eloHoverDot" cx="0" cy="0" r="5" fill="#f59e0b" stroke="#0b0f17" stroke-width="2" visibility="hidden" />
      </svg>
    `;

    const svgEl = document.getElementById("eloInteractiveSvg");
    const hoverDot = document.getElementById("eloHoverDot");
    const hoverGuide = document.getElementById("eloHoverGuide");

    svgEl.addEventListener("mousemove", (ev) => {
      const rect = svgEl.getBoundingClientRect();
      const relX = ((ev.clientX - rect.left) / rect.width) * width;
      const ratio = clamp((relX - padL) / plotW, 0, 1);
      const idx = Math.round(ratio * (coords.length - 1));
      const item = coords[idx];
      if (!item) return;

      hoverDot.setAttribute("cx", item.x.toFixed(1));
      hoverDot.setAttribute("cy", item.y.toFixed(1));
      hoverDot.setAttribute("visibility", "visible");
      hoverGuide.setAttribute("x1", item.x.toFixed(1));
      hoverGuide.setAttribute("x2", item.x.toFixed(1));
      hoverGuide.setAttribute("visibility", "visible");

      const g = item.game;
      const dateStr = new Date(g.endTimeMs).toLocaleDateString("vi-VN");
      const resLabel =
        g.outcome === "win" ? "Thắng" : g.outcome === "draw" ? "Hòa" : "Thua";
      dom.eloChartTooltip.innerHTML = `
        <div><strong>Elo ${g.playerRating}</strong> • ${dateStr}</div>
        <div>${resLabel} vs ${escapeHtml(g.oppUsername)} (${g.oppRating})</div>
        <div class="muted">${escapeHtml(g.opening)}</div>
      `;
      dom.eloChartTooltip.classList.remove("hidden");

      const leftPx = clamp(ev.clientX - rect.left - 75, 6, Math.max(8, rect.width - 210));
      const topPx = Math.max(4, (item.y / height) * rect.height - 68);
      dom.eloChartTooltip.style.left = `${leftPx}px`;
      dom.eloChartTooltip.style.top = `${topPx}px`;
    });

    svgEl.addEventListener("mouseleave", () => {
      hoverDot.setAttribute("visibility", "hidden");
      hoverGuide.setAttribute("visibility", "hidden");
      dom.eloChartTooltip.classList.add("hidden");
    });
  }

  // Render danh sách Khai cuộc Trắng & Đen
  function renderOpenings(m) {
    const renderList = (items) => {
      if (!items.length) {
        return `<p class="muted small-note">Chưa có dữ liệu ván cờ ở màu quân này.</p>`;
      }
      return items
        .slice(0, 6)
        .map((op) => {
          const wr = Math.round(op.winRate);
          const dr = Math.round(pct(op.draws, op.total));
          const lr = Math.max(0, 100 - wr - dr);

          let tagClass = "tag-neutral";
          let tagLabel = "Ổn định";
          if (op.total >= 3 && op.winRate >= 56) {
            tagClass = "tag-strong";
            tagLabel = "Vũ khí chủ lực";
          } else if (op.total >= 3 && op.winRate <= 42) {
            tagClass = "tag-weak";
            tagLabel = "Điểm yếu cần ôn";
          }

          return `
            <div class="opening-item">
              <div class="opening-top">
                <span class="opening-name">${escapeHtml(op.name)}</span>
                <span class="opening-tag ${tagClass}">${tagLabel}</span>
              </div>
              <div class="stacked-bar">
                <div class="bar-win" style="width:${wr}%"></div>
                <div class="bar-draw" style="width:${dr}%"></div>
                <div class="bar-loss" style="width:${lr}%"></div>
              </div>
              <div class="opening-meta">
                <span><strong>${op.total}</strong> ván (${op.wins}T - ${op.draws}H - ${op.losses}B)</span>
                <span>Tỷ lệ thắng: <strong>${wr}%</strong></span>
              </div>
            </div>
          `;
        })
        .join("");
    };

    dom.whiteOpeningsList.innerHTML = renderList(m.whiteOpenings);
    dom.blackOpeningsList.innerHTML = renderList(m.blackOpenings);
  }

  // Render Nguyên nhân Thua/Thắng, Tâm lý Tilt & Khung giờ vàng
  function renderTerminationsAndPsychology(m) {
    const renderReasonGroup = (obj, totalCount, labelsMap, fillCls) => {
      const entries = Object.entries(obj).sort((a, b) => b[1] - a[1]);
      if (!entries.length) {
        return `<p class="muted small-note">Không có dữ liệu trong khoảng này.</p>`;
      }
      return entries
        .map(([code, count]) => {
          const share = Math.round(pct(count, totalCount));
          return `
            <div class="reason-item">
              <div class="reason-row">
                <span>${escapeHtml(labelsMap[code] || code)}</span>
                <strong>${count} (${share}%)</strong>
              </div>
              <div class="reason-track">
                <div class="${fillCls}" style="width:${share}%"></div>
              </div>
            </div>
          `;
        })
        .join("");
    };

    dom.lossReasonsList.innerHTML = renderReasonGroup(
      m.lossReasons,
      m.losses,
      LOSS_REASON_LABELS,
      "reason-fill-loss"
    );
    dom.winReasonsList.innerHTML = renderReasonGroup(
      m.winReasons,
      m.wins,
      WIN_REASON_LABELS,
      "reason-fill-win"
    );

    // Thẻ phân tích Tâm lý & Áp lực thời gian
    const psychHtml = [];

    if (m.postTiltGames >= 3) {
      if (m.tiltDrop >= 8) {
        psychHtml.push(`
          <div class="psych-item">
            🔥 <strong>Cảnh báo hội chứng "Tilt" (Cố gỡ):</strong> Sau khi thua từ 2 ván liên tiếp trở lên, tỷ lệ thắng của bạn tụt xuống chỉ còn <strong>${Math.round(
              m.postTiltWinRate
            )}%</strong> (giảm ${Math.round(
          m.tiltDrop
        )}% so với bình thường). Hãy nghỉ 15 phút ngay khi thua 2 ván liền!
          </div>
        `);
      } else {
        psychHtml.push(`
          <div class="psych-item">
            🧘 <strong>Kiểm soát tâm lý tốt:</strong> Ngay cả sau khi thua 2+ ván liên tiếp (${
              m.postTiltGames
            } lần), tỷ lệ thắng ở ván kế tiếp của bạn vẫn đạt <strong>${Math.round(
          m.postTiltWinRate
        )}%</strong>. Bạn không bị tâm lý cay cú chi phối.
          </div>
        `);
      }
    } else {
      psychHtml.push(`
        <div class="psych-item">
          🧘 <strong>Tâm lý ổn định:</strong> Chuỗi thua dài nhất của bạn chỉ là <strong>${m.maxLoseStreak} ván</strong> — bạn biết điểm dừng hợp lý khi phong độ không tốt.
        </div>
      `);
    }

    if (m.liveTimedGames >= 5) {
      psychHtml.push(`
        <div class="psych-item">
          ⏱ <strong>Áp lực đồng hồ (Time Trouble):</strong> Có <strong>${
            m.timeTroubleGames
          }/${m.liveTimedGames} ván</strong> (${Math.round(
        m.timeTroubleRate
      )}%) bạn rơi vào tình trạng cạn giờ nguy hiểm ở cuối trận hoặc hết giờ.
        </div>
      `);
    }

    if (m.higherOppGames >= 3) {
      psychHtml.push(`
        <div class="psych-item">
          ⚔️ <strong>Bản lĩnh trước đối thủ Elo cao hơn:</strong> Bạn đã giành <strong>${
            m.upsetWins
          } chiến thắng</strong> trong ${
        m.higherOppGames
      } lần chạm trán đối thủ cao hơn ít nhất 25 Elo.
        </div>
      `);
    }

    dom.psychologyInsights.innerHTML = psychHtml.join("");

    // Khung giờ trong ngày
    const buckets = [m.tod.morning, m.tod.afternoon, m.tod.evening, m.tod.night];
    const qualified = buckets.filter((b) => b.total >= 4);
    let bestBucket = null;
    let worstBucket = null;
    if (qualified.length >= 2) {
      const sortedB = [...qualified].sort(
        (a, b) => pct(b.wins, b.total) - pct(a.wins, a.total)
      );
      bestBucket = sortedB[0];
      worstBucket = sortedB[sortedB.length - 1];
    }

    dom.timeOfDayGrid.innerHTML = buckets
      .map((b) => {
        const wr = b.total ? Math.round(pct(b.wins, b.total)) : null;
        const cls =
          b === bestBucket ? "best-tod" : b === worstBucket ? "worst-tod" : "";
        return `
          <div class="tod-box ${cls}">
            <div class="tod-label">${escapeHtml(b.label)}</div>
            <div class="tod-rate ${
              b === bestBucket ? "text-win" : b === worstBucket ? "text-loss" : ""
            }">${wr !== null ? `${wr}%` : "—"}</div>
            <div class="tod-games">${b.total} ván</div>
          </div>
        `;
      })
      .join("");
  }

  // Huấn luyện viên cá nhân hóa: Điểm mạnh, Điểm yếu & Lộ trình hành động
  function renderCoachingPlan(m) {
    const strengths = [];
    const weaknesses = [];
    const roadmap = [];

    // 1. Chẩn đoán Khai cuộc mạnh/yếu
    const bestWhite = m.whiteOpenings.find((o) => o.total >= 3 && o.winRate >= 55);
    if (bestWhite) {
      strengths.push(
        `Vũ khí Quân Trắng sắc bén với <strong>${escapeHtml(
          bestWhite.name
        )}</strong>: đạt tỷ lệ thắng <strong>${Math.round(bestWhite.winRate)}%</strong> qua ${
          bestWhite.total
        } ván.`
      );
    }

    const bestBlack = m.blackOpenings.find((o) => o.total >= 3 && o.winRate >= 53);
    if (bestBlack) {
      strengths.push(
        `Phòng thủ Quân Đen đáng tin cậy ở <strong>${escapeHtml(
          bestBlack.name
        )}</strong> (${Math.round(bestBlack.winRate)}% thắng / ${bestBlack.total} ván).`
      );
    }

    const weakOpening = [...m.whiteOpenings, ...m.blackOpenings].find(
      (o) => o.total >= 4 && o.winRate <= 42
    );
    if (weakOpening) {
      weaknesses.push(
        `Mất nhiều điểm ở <strong>${escapeHtml(
          weakOpening.name
        )}</strong>: tỷ lệ thắng chỉ đạt <strong>${Math.round(
          weakOpening.winRate
        )}%</strong> trong ${weakOpening.total} ván.`
      );
      roadmap.push({
        step: "Ưu tiên số 1 • Khai cuộc",
        title: `Vá lỗ hổng ở ${weakOpening.name}`,
        desc: `Bạn đang gặp bất lợi thế trận lặp đi lặp lại ở khai cuộc này (${weakOpening.losses} thua/${weakOpening.total} ván). Hãy mở lại 3 ván thua gần nhất của biến này để tìm nước đi đầu tiên bạn rời khỏi lý thuyết chuẩn.`,
        drill: "Bài tập: Dành 15 phút xem Opening Explorer trên Chess.com cho 8 nước đầu của khai cuộc này.",
      });
    }

    // 2. Chẩn đoán chênh lệch màu quân
    if (m.colorStats.black.total >= 6 && m.whiteWinRate - m.blackWinRate >= 11) {
      weaknesses.push(
        `Chênh lệch lớn giữa hai màu quân: Quân Đen chỉ thắng <strong>${Math.round(
          m.blackWinRate
        )}%</strong> so với <strong>${Math.round(m.whiteWinRate)}%</strong> khi cầm Quân Trắng.`
      );
      roadmap.push({
        step: "Cân bằng Màu quân",
        title: "Xây dựng bộ khung phòng thủ cố định cho Quân Đen",
        desc: "Thay vì ứng biến ngẫu hứng theo nước đi của Trắng, hãy cố định đúng 1 hệ thống phòng thủ chống 1.e4 (ví dụ Caro-Kann hoặc e5) và 1 hệ thống chống 1.d4 (ví dụ Queen's Gambit Declined hoặc Slav).",
        drill: "Bài tập: Chơi 10 ván tiếp theo chỉ trung thành với 1 khai cuộc Quân Đen duy nhất và phân tích lại sau trận.",
      });
    } else if (m.colorStats.black.total >= 5 && m.blackWinRate >= 50) {
      strengths.push(
        `Khả năng phản công bằng Quân Đen rất tốt (${Math.round(
          m.blackWinRate
        )}% thắng), giúp bạn kiếm điểm ổn định dù đi hậu.`
      );
    }

    // 3. Chẩn đoán Quản lý thời gian
    if (m.timeoutLossShare >= 22 || m.timeTroubleRate >= 32) {
      weaknesses.push(
        `Tổn thất điểm số do đồng hồ: <strong>${Math.round(
          m.timeoutLossShare
        )}%</strong> số trận thua của bạn là do hết giờ, và ${Math.round(
          m.timeTroubleRate
        )}% số ván bị cạn giờ cuối trận.`
      );
      roadmap.push({
        step: "Kỷ luật Thời gian",
        title: "Quy tắc phân bổ thời gian 20-60-20",
        desc: "Không tiêu tốn quá 20% tổng quỹ thời gian cho 12 nước khai cuộc đầu tiên. Khi thế cờ không có đòn chiến thuật trực tiếp, hãy ưu tiên nước phát triển quân an toàn thay vì tính toán quá sâu.",
        drill: "Bài tập: Chuyển sang thể thức có cộng giây (ví dụ 10|0 → 10|5 hoặc 3|2) để rèn kỹ năng kết thúc ván cờ không bị rụng kim.",
      });
    } else if (m.losses >= 3 && m.timeoutLossShare <= 10) {
      strengths.push(
        `Kiểm soát thời gian kỷ luật: chỉ có ${Math.round(
          m.timeoutLossShare
        )}% số ván thua đến từ việc hết giờ.`
      );
    }

    // 4. Chẩn đoán Thua nhanh / Sập bẫy chiến thuật sớm
    if (m.earlyLossRatio >= 16) {
      weaknesses.push(
        `Tỷ lệ thua chóng vánh dưới 20 nước khá cao (<strong>${Math.round(
          m.earlyLossRatio
        )}%</strong> tổng số ván), thường xuất phát từ bỏ sót đòn chiến thuật cơ bản hoặc treo quân sớm.`
      );
      roadmap.push({
        step: "Phòng chống Blunder sớm",
        title: "Checklist 3 câu hỏi trước mỗi nước đi",
        desc: "Trước khi đặt quân ở 20 nước đầu, luôn kiểm tra nhanh: đối phương vừa đe dọa gì? Nước đi của mình có bỏ lỏng quân bảo vệ nào không? Vua đã nhập thành an toàn chưa?",
        drill: "Bài tập: Khởi động 10 bài Giải thế cờ (Puzzles chủ đề Hanging Pieces & Forks) trước khi bấm tìm trận xếp hạng đầu tiên trong ngày.",
      });
    }

    // 5. Chẩn đoán Cờ tàn
    const endWinRate = pct(m.phases.end.wins, m.phases.end.total);
    if (m.phases.end.total >= 5 && endWinRate < m.winRate - 8) {
      weaknesses.push(
        `Hụt hơi khi vào Cờ tàn (≥ 40 nước): tỷ lệ thắng giảm còn <strong>${Math.round(
          endWinRate
        )}%</strong> (thấp hơn trung bình chung ${Math.round(m.winRate)}%).`
      );
      roadmap.push({
        step: "Kỹ thuật Cờ tàn",
        title: "Nâng cao kỹ năng chuyển hóa Cờ tàn Xe & Tốt",
        desc: "Hơn 65% các ván cờ kéo qua nước 40 đều dẫn về cờ tàn Xe. Nắm vững nguyên tắc kích hoạt Vua sớm và đặt Xe sau Tốt thông sẽ đảo ngược hàng loạt ván thua đáng tiếc.",
        drill: "Bài tập: Luyện mục Endgame Drills (Tàn cuộc Xe cơ bản: Lucena, Philidor & Tàn cuộc Vua-Tốt) 2 buổi/tuần.",
      });
    } else if (m.phases.end.total >= 5 && endWinRate >= 54) {
      strengths.push(
        `Bản lĩnh Cờ tàn ấn tượng: bạn thắng tới <strong>${Math.round(
          endWinRate
        )}%</strong> trong các cuộc đấu trí dài hơi từ 40 nước trở lên.`
      );
    }

    // 6. Chẩn đoán Tâm lý Tilt
    if (m.postTiltGames >= 3 && m.tiltDrop >= 10) {
      weaknesses.push(
        `Tâm lý "cố gỡ" sau chuỗi thua làm tỷ lệ thắng rơi từ ${Math.round(
          m.winRate
        )}% xuống chỉ còn <strong>${Math.round(m.postTiltWinRate)}%</strong>.`
      );
    }

    // Đảm bảo luôn có đủ nhận xét hữu ích ngay cả với tài khoản cân bằng
    if (!strengths.length) {
      strengths.push(
        `Duy trì tỷ lệ thắng tổng thể <strong>${Math.round(
          m.winRate
        )}%</strong> với lối chơi tương đối cân bằng giữa các giai đoạn.`
      );
    }
    if (m.maxWinStreak >= 4) {
      strengths.push(
        `Khả năng bùng nổ phong độ cao với chuỗi thắng liên tiếp lên tới <strong>${m.maxWinStreak} ván</strong>.`
      );
    }

    if (!weaknesses.length) {
      weaknesses.push(
        "Không có điểm nghẽn nghiêm trọng nào nổi cộm; để bứt phá tiếp, bạn cần nâng độ chính xác trung cuộc và giảm các sai lầm nhỏ (Inaccuracies)."
      );
    }

    // Bổ sung bài tập chuẩn hóa theo mốc Elo hiện tại của kỳ thủ để luôn đủ 3 trụ cột luyện tập
    const elo = m.representativeElo;
    let bracketLabel = `Mốc Elo ~${elo}`;
    if (elo < 1000) {
      bracketLabel = `Phù hợp mốc Elo ${elo} (Nền tảng & Chống treo quân)`;
      if (roadmap.length < 3) {
        roadmap.push({
          step: "Trụ cột Chiến thuật",
          title: "Loại bỏ hoàn toàn lỗi treo quân 1–2 nước",
          desc: "Ở ngưỡng Elo dưới 1000, hơn 80% ván đấu được định đoạt bởi việc ăn quân không được bảo vệ hoặc đòn chiếu bắt đôi (Fork).",
          drill: "Bài tập: Giải 15 câu Puzzles chậm mỗi ngày (không đoán mò, tính hết biến trả lời của đối phương rồi mới đi).",
        });
      }
    } else if (elo < 1500) {
      bracketLabel = `Phù hợp mốc Elo ${elo} (Chiến thuật & Kế hoạch trung cuộc)`;
      if (roadmap.length < 3) {
        roadmap.push({
          step: "Trụ cột Trung cuộc",
          title: "Tận dụng ô yếu & phối hợp quân nhẹ ở Trung cuộc",
          desc: "Ở mốc 1000–1500, khi hai bên đều đã biết phát triển quân cơ bản, người thắng là người biết lập kế hoạch khi không có đòn ăn quân trực tiếp.",
          drill: "Bài tập: Sau mỗi ván thua, bật Game Review tìm duy nhất 1 nước bước ngoặt (Blunder/Mistake đầu tiên) và ghi nhớ mô-típ đó.",
        });
      }
    } else {
      bracketLabel = `Phù hợp mốc Elo ${elo} (Tính toán sâu & Cấu trúc tốt)`;
      if (roadmap.length < 3) {
        roadmap.push({
          step: "Trụ cột Nâng cao",
          title: "Tối ưu cấu trúc Tốt & Tính toán biến bắt buộc (Calculation)",
          desc: "Ở trình độ trên 1500, việc nhận diện điểm yếu cấu trúc tốt dài hạn và phòng ngừa ý đồ đối phương (Prophylaxis) sẽ tạo nên sự khác biệt.",
          drill: "Bài tập: Chơi ít nhất 2–3 ván Rapid (15|10 hoặc 10|5) mỗi tuần và tự phân tích lại không dùng Engine trước khi bật Stockfish kiểm tra.",
        });
      }
    }

    if (roadmap.length < 3) {
      roadmap.push({
        step: "Thói quen Vàng",
        title: "Quy tắc dừng lỗ & Ôn tập thực chiến",
        desc: "Chỉ chơi xếp hạng trong khung giờ bạn tỉnh táo nhất và áp dụng kỷ luật dừng chơi xếp hạng ngay khi thua 2 hoặc 3 ván liên tiếp trong một phiên.",
        drill: "Bài tập: Áp dụng quy tắc '80% thời gian thi đấu – 20% thời gian xem lại ván vừa đánh'.",
      });
    }

    dom.strengthsList.innerHTML = strengths
      .slice(0, 4)
      .map((s) => `<li>${s}</li>`)
      .join("");
    dom.weaknessesList.innerHTML = weaknesses
      .slice(0, 4)
      .map((w) => `<li>${w}</li>`)
      .join("");
    dom.roadmapBracketTag.textContent = bracketLabel;

    dom.trainingRoadmapGrid.innerHTML = roadmap
      .slice(0, 3)
      .map(
        (card) => `
        <div class="roadmap-card">
          <span class="roadmap-step-tag">${escapeHtml(card.step)}</span>
          <h5>${escapeHtml(card.title)}</h5>
          <p>${escapeHtml(card.desc)}</p>
          <div class="roadmap-drill">👉 ${escapeHtml(card.drill)}</div>
        </div>
      `
      )
      .join("");
  }

  // Bảng ván đấu gần đây có bộ lọc để người dùng bấm sang Chess.com xem lại ngay
  function renderRecentGamesTable() {
    const mode = state.recentTableFilter;
    let list = [...state.filteredGames].reverse();

    if (mode === "loss") {
      list = list.filter((g) => g.outcome === "loss");
    } else if (mode === "win") {
      list = list.filter((g) => g.outcome === "win");
    } else if (mode === "timeout") {
      list = list.filter((g) => g.howLost === "timeout" || g.howWon === "timeout");
    } else if (mode === "short_loss") {
      list = list.filter((g) => g.outcome === "loss" && g.moveCount > 0 && g.moveCount < 22);
    }

    const topRows = list.slice(0, 20);
    if (!topRows.length) {
      dom.recentGamesBody.innerHTML = `
        <tr>
          <td colspan="8" class="muted" style="text-align:center;padding:1.5rem;">
            Không có ván đấu nào khớp điều kiện lọc này.
          </td>
        </tr>
      `;
      return;
    }

    dom.recentGamesBody.innerHTML = topRows
      .map((g) => {
        const dateStr = g.endTimeMs
          ? new Date(g.endTimeMs).toLocaleDateString("vi-VN")
          : "—";
        const colorLabel = g.color === "white" ? "⬜ Trắng" : "⬛ Đen";
        const resClass =
          g.outcome === "win"
            ? "res-win"
            : g.outcome === "draw"
            ? "res-draw"
            : "res-loss";

        let detailText = "Hòa";
        if (g.outcome === "win") {
          detailText =
            g.howWon === "checkmated"
              ? "Thắng (Chiếu hết)"
              : g.howWon === "timeout"
              ? "Thắng (Hết giờ)"
              : "Thắng";
        } else if (g.outcome === "loss") {
          detailText =
            g.howLost === "checkmated"
              ? "Thua (Chiếu hết)"
              : g.howLost === "timeout"
              ? "Thua (Hết giờ)"
              : g.howLost === "resigned"
              ? "Thua (Đầu hàng)"
              : "Thua";
        }

        const accNote =
          typeof g.accuracy === "number" ? ` • ${g.accuracy.toFixed(1)}%` : "";

        return `
          <tr>
            <td>${dateStr}</td>
            <td>${escapeHtml(TIME_CLASS_NAMES[g.timeClass] || g.timeClass)} (${
          g.playerRating
        })</td>
            <td>${colorLabel}</td>
            <td><strong>${escapeHtml(g.oppUsername)}</strong> <span class="muted">(${
          g.oppRating
        })</span></td>
            <td>${escapeHtml(g.opening)}</td>
            <td>${g.moveCount || "—"}</td>
            <td><span class="result-pill ${resClass}">${detailText}${accNote}</span></td>
            <td>
              <a href="${escapeHtml(
                g.url
              )}" target="_blank" rel="noopener noreferrer" class="review-btn">
                Phân tích ↗
              </a>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  // Gắn kết các sự kiện giao diện
  function bindEvents() {
    dom.searchForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const username = dom.usernameInput.value.trim();
      const months = parseInt(dom.monthsSelect.value, 10) || 3;
      if (username) {
        loadPlayerAnalysis(username, months);
      }
    });

    dom.monthsSelect.addEventListener("change", () => {
      if (state.username) {
        const months = parseInt(dom.monthsSelect.value, 10) || 3;
        loadPlayerAnalysis(state.username, months);
      }
    });

    document.addEventListener("click", (e) => {
      const chip = e.target.closest(".sample-chip, .saved-user-chip");
      if (chip && chip.dataset.username) {
        dom.usernameInput.value = chip.dataset.username;
        const months = parseInt(dom.monthsSelect.value, 10) || 3;
        loadPlayerAnalysis(chip.dataset.username, months);
      }
    });

    dom.timeClassTabs.addEventListener("click", (e) => {
      const btn = e.target.closest(".tab-btn");
      if (!btn) return;
      dom.timeClassTabs
        .querySelectorAll(".tab-btn")
        .forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.selectedTimeClass = btn.dataset.tc || "all";
      if (state.allGames.length) {
        applyFiltersAndRender();
      }
    });

    dom.ratedOnlyToggle.addEventListener("change", () => {
      state.ratedOnly = dom.ratedOnlyToggle.checked;
      if (state.allGames.length) {
        applyFiltersAndRender();
      }
    });

    dom.recentGamesFilter.addEventListener("change", () => {
      state.recentTableFilter = dom.recentGamesFilter.value;
      if (state.filteredGames.length) {
        renderRecentGamesTable();
      }
    });
  }

  function init() {
    renderSavedUsersBar();
    bindEvents();

    // Hỗ trợ mở thẳng bằng URL ?user=ten_tai_khoan
    const params = new URLSearchParams(window.location.search);
    const urlUser = params.get("user");
    const saved = getSavedUsers();
    if (urlUser) {
      dom.usernameInput.value = urlUser;
      loadPlayerAnalysis(urlUser, 3);
    } else if (saved.length > 0) {
      dom.usernameInput.value = saved[0];
    }
  }

  init();
})();
