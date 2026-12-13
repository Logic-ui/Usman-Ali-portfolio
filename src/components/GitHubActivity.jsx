import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Github,
  GitBranch,
  Star,
  GitFork,
  ExternalLink,
  Search,
  X,
  RefreshCw,
  Flame,
  Calendar,
  Activity,
  Globe,
  Code2,
  FolderGit2,
  Sparkles,
  CheckCircle2
} from 'lucide-react';
import {
  GITHUB_USERNAME,
  fallbackGithubProfile,
  fallbackGithubRepos,
  fallbackGithubContributions,
  repoDescriptionsFallback
} from '../data/githubData';
import { soundFx } from '../utils/soundEffects';
import TiltCard from './TiltCard';

const LANGUAGE_COLORS = {
  Python: '#3572A5',
  JavaScript: '#f1e05a',
  TypeScript: '#3178c6',
  'Jupyter Notebook': '#DA5B0B',
  HTML: '#e34c26',
  CSS: '#563d7c',
  PHP: '#4F5D95',
  'Docs / BI': '#06b6d4'
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatUtcDate(dateObj) {
  return dateObj.toISOString().slice(0, 10);
}

function formatReadableDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

function formatRepoDate(isoStr) {
  if (!isoStr) return '';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return '';
  return `${MONTHS[dt.getUTCMonth()]} ${dt.getUTCFullYear()}`;
}

function getRepoLanguage(repo) {
  return repo.language || 'Docs / BI';
}

function computeLongestStreak(contributions) {
  if (!contributions || contributions.length === 0) return 0;
  const activeDates = contributions
    .filter((c) => c.count > 0)
    .map((c) => c.date)
    .sort();
  if (activeDates.length === 0) return 0;

  let longest = 1;
  let current = 1;
  for (let i = 1; i < activeDates.length; i++) {
    const prev = Date.parse(`${activeDates[i - 1]}T00:00:00Z`);
    const curr = Date.parse(`${activeDates[i]}T00:00:00Z`);
    const diffDays = Math.round((curr - prev) / 86400000);
    if (diffDays === 1) {
      current += 1;
      if (current > longest) longest = current;
    } else if (diffDays > 1) {
      current = 1;
    }
  }
  return longest;
}

export default function GitHubActivity() {
  const [profile, setProfile] = useState(fallbackGithubProfile);
  const [repos, setRepos] = useState(fallbackGithubRepos);
  const [contribData, setContribData] = useState(fallbackGithubContributions);
  const [syncStatus, setSyncStatus] = useState('syncing'); // 'syncing' | 'live' | 'snapshot'
  const [lastSyncedAt, setLastSyncedAt] = useState('');

  // Heatmap controls
  const availableYears = useMemo(() => {
    const years = Object.keys(contribData?.total || {}).sort((a, b) => Number(b) - Number(a));
    return years.length > 0 ? years : ['2026', '2025', '2024'];
  }, [contribData]);

  const [selectedPeriod, setSelectedPeriod] = useState('2026');
  const [hoveredDay, setHoveredDay] = useState(null);

  // Repo explorer controls
  const [selectedLang, setSelectedLang] = useState('All');
  const [liveOnly, setLiveOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('pushed'); // 'pushed' | 'stars' | 'name'

  const fetchLiveGitHub = useCallback(async () => {
    setSyncStatus('syncing');
    try {
      const [profileRes, reposRes, contribRes] = await Promise.allSettled([
        fetch(`https://api.github.com/users/${GITHUB_USERNAME}`),
        fetch(`https://api.github.com/users/${GITHUB_USERNAME}/repos?per_page=100&sort=pushed`),
        fetch(`https://github-contributions-api.jogruber.de/v4/${GITHUB_USERNAME}`)
      ]);

      let anyLiveSuccess = false;

      if (profileRes.status === 'fulfilled' && profileRes.value.ok) {
        const pJson = await profileRes.value.json();
        if (pJson && pJson.login) {
          setProfile(pJson);
          anyLiveSuccess = true;
        }
      }

      if (reposRes.status === 'fulfilled' && reposRes.value.ok) {
        const rJson = await reposRes.value.json();
        if (Array.isArray(rJson) && rJson.length > 0) {
          setRepos(rJson);
          anyLiveSuccess = true;
        }
      }

      if (contribRes.status === 'fulfilled' && contribRes.value.ok) {
        const cJson = await contribRes.value.json();
        if (cJson && Array.isArray(cJson.contributions)) {
          setContribData(cJson);
          anyLiveSuccess = true;
        }
      }

      setSyncStatus(anyLiveSuccess ? 'live' : 'snapshot');
      if (anyLiveSuccess) {
        setLastSyncedAt(
          new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        );
      }
    } catch {
      setSyncStatus('snapshot');
    }
  }, []);

  useEffect(() => {
    fetchLiveGitHub();
  }, [fetchLiveGitHub]);

  // All-time total contributions across all years
  const allTimeContributions = useMemo(() => {
    const totals = contribData?.total || {};
    return Object.values(totals).reduce((sum, val) => sum + (Number(val) || 0), 0);
  }, [contribData]);

  const longestStreak = useMemo(() => {
    return computeLongestStreak(contribData?.contributions || []);
  }, [contribData]);

  // Build 53-week calendar grid for selectedPeriod ('recent' or 'YYYY')
  const calendarModel = useMemo(() => {
    const lookup = new Map();
    (contribData?.contributions || []).forEach((item) => {
      lookup.set(item.date, item);
    });

    let startRange;
    let endRange;

    if (selectedPeriod === 'recent') {
      const now = new Date();
      endRange = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      startRange = new Date(endRange.getTime() - 364 * 86400000);
    } else {
      const yearNum = Number(selectedPeriod) || 2026;
      startRange = new Date(Date.UTC(yearNum, 0, 1));
      endRange = new Date(Date.UTC(yearNum, 11, 31));
    }

    // Align grid to Sunday .. Saturday columns
    const gridStart = new Date(startRange);
    gridStart.setUTCDate(gridStart.getUTCDate() - gridStart.getUTCDay());

    const gridEnd = new Date(endRange);
    gridEnd.setUTCDate(gridEnd.getUTCDate() + (6 - gridEnd.getUTCDay()));

    const weeks = [];
    const monthLabels = [];
    let currentWeek = [];
    let lastLabelCol = -4;
    let rangeCount = 0;
    let activeDays = 0;
    let bestDay = { date: '', count: 0 };

    const cursor = new Date(gridStart);
    while (cursor <= gridEnd) {
      const dateStr = formatUtcDate(cursor);
      const inRange = cursor >= startRange && cursor <= endRange;
      const entry = lookup.get(dateStr);
      const count = inRange && entry ? entry.count : 0;
      const level = inRange && entry ? entry.level : 0;

      if (inRange) {
        rangeCount += count;
        if (count > 0) activeDays += 1;
        if (count > bestDay.count) {
          bestDay = { date: dateStr, count };
        }
      }

      currentWeek.push({
        date: dateStr,
        count,
        level,
        inRange,
        month: cursor.getUTCMonth(),
        dayOfMonth: cursor.getUTCDate()
      });

      if (currentWeek.length === 7) {
        const colIdx = weeks.length;
        const firstInRange = currentWeek.find((d) => d.inRange && (d.dayOfMonth <= 7 || colIdx === 0));
        if (firstInRange && colIdx - lastLabelCol >= 3) {
          monthLabels.push({ colIdx, label: MONTHS[firstInRange.month] });
          lastLabelCol = colIdx;
        }
        weeks.push(currentWeek);
        currentWeek = [];
      }

      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    const displayTotal =
      selectedPeriod !== 'recent' && contribData?.total?.[selectedPeriod] != null
        ? contribData.total[selectedPeriod]
        : rangeCount;

    return {
      weeks,
      monthLabels,
      totalInRange: displayTotal,
      activeDays,
      bestDay
    };
  }, [contribData, selectedPeriod]);

  // Language distribution across all repositories
  const languageStats = useMemo(() => {
    const counts = {};
    repos.forEach((r) => {
      const lang = getRepoLanguage(r);
      counts[lang] = (counts[lang] || 0) + 1;
    });
    const total = repos.length || 1;
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({
        name,
        count,
        pct: Math.round((count / total) * 100),
        color: LANGUAGE_COLORS[name] || '#94a3b8'
      }));
  }, [repos]);

  const liveDeployedCount = useMemo(
    () => repos.filter((r) => Boolean(r.homepage && r.homepage.trim())).length,
    [repos]
  );

  const totalStars = useMemo(
    () => repos.reduce((sum, r) => sum + (r.stargazers_count || 0), 0),
    [repos]
  );

  // Filtered & sorted repositories
  const filteredRepos = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = repos.filter((repo) => {
      const lang = getRepoLanguage(repo);
      const desc = (repo.description || repoDescriptionsFallback[repo.name] || '').toLowerCase();
      const matchesLang = selectedLang === 'All' || lang === selectedLang;
      const matchesLive = !liveOnly || Boolean(repo.homepage && repo.homepage.trim());
      const matchesQuery =
        !q ||
        repo.name.toLowerCase().includes(q) ||
        desc.includes(q) ||
        lang.toLowerCase().includes(q);
      return matchesLang && matchesLive && matchesQuery;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'stars') {
        return (b.stargazers_count || 0) - (a.stargazers_count || 0) ||
          new Date(b.pushed_at) - new Date(a.pushed_at);
      }
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name);
      }
      return new Date(b.pushed_at) - new Date(a.pushed_at);
    });
  }, [repos, selectedLang, liveOnly, searchQuery, sortBy]);

  return (
    <section id="github" className="section-wrapper">
      <div className="container">
        {/* Section Header */}
        <div className="section-header">
          <span className="section-tag">
            <Github size={14} /> Open Source &amp; Code Telemetry
          </span>
          <h2 className="section-title">
            GitHub <span className="text-gradient shimmer-text">Contributions &amp; Repositories</span>
          </h2>
          <p className="section-subtitle">
            Explore my complete GitHub commit history across all years alongside every public repository —
            synced live from <span className="font-mono text-cyan-400">@{GITHUB_USERNAME}</span>.
          </p>
        </div>

        {/* ================= 1. GitHub Profile & Telemetry Card ================= */}
        <div className="github-dashboard-card border-beam-card">
          {/* Top Bar: Identity + Live Sync Status */}
          <div className="github-profile-topbar">
            <div className="github-identity">
              <div className="github-identity-head">
                <img
                  src={profile.avatar_url || '/images/Usman.jpg'}
                  alt={profile.name || GITHUB_USERNAME}
                  className="github-avatar"
                  loading="lazy"
                />
                <div className="github-handle-row">
                  <span className="github-display-name">{profile.name || 'Usman Ali'}</span>
                  <a
                    href={profile.html_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="github-handle-pill font-mono"
                    onClick={() => soundFx.playPop()}
                  >
                    @{profile.login || GITHUB_USERNAME} <ExternalLink size={12} />
                  </a>
                </div>
              </div>
              <p className="github-bio-line">{profile.bio}</p>
            </div>

            <div className="github-sync-controls">
              <span className={`github-sync-pill font-mono ${syncStatus}`}>
                <span className="sync-dot" />
                {syncStatus === 'syncing'
                  ? 'Syncing GitHub...'
                  : syncStatus === 'live'
                  ? `Live Synced${lastSyncedAt ? ` · ${lastSyncedAt}` : ''}`
                  : 'Verified Snapshot'}
              </span>
              <button
                type="button"
                className="github-refresh-btn font-mono"
                onClick={() => {
                  soundFx.playPop();
                  fetchLiveGitHub();
                }}
                disabled={syncStatus === 'syncing'}
                title="Refresh live GitHub data"
              >
                <RefreshCw size={13} className={syncStatus === 'syncing' ? 'spinner-icon' : ''} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* 4-Metric Telemetry Strip */}
          <div className="github-metrics-grid">
            <div className="github-metric-box">
              <div className="metric-icon-badge cyan">
                <Activity size={17} />
              </div>
              <div className="metric-text">
                <span className="metric-value font-mono">{allTimeContributions}</span>
                <span className="metric-label">Total Contributions</span>
                <span className="metric-sub font-mono">2024 – {availableYears[0] || '2026'}</span>
              </div>
            </div>

            <div className="github-metric-box">
              <div className="metric-icon-badge indigo">
                <FolderGit2 size={17} />
              </div>
              <div className="metric-text">
                <span className="metric-value font-mono">{repos.length}</span>
                <span className="metric-label">Public Repositories</span>
                <span className="metric-sub font-mono">{totalStars} GitHub Stars</span>
              </div>
            </div>

            <div className="github-metric-box">
              <div className="metric-icon-badge emerald">
                <Globe size={17} />
              </div>
              <div className="metric-text">
                <span className="metric-value font-mono">{liveDeployedCount}</span>
                <span className="metric-label">Live Deployments</span>
                <span className="metric-sub font-mono">Vercel Hosted</span>
              </div>
            </div>

            <div className="github-metric-box">
              <div className="metric-icon-badge amber">
                <Flame size={17} />
              </div>
              <div className="metric-text">
                <span className="metric-value font-mono">{longestStreak}d</span>
                <span className="metric-label">Longest Streak</span>
                <span className="metric-sub font-mono">
                  {calendarModel.bestDay.count > 0
                    ? `Peak: ${calendarModel.bestDay.count}/day`
                    : 'Consistent Commits'}
                </span>
              </div>
            </div>
          </div>

          {/* ================= 2. Contribution Heatmap Calendar ================= */}
          <div className="github-heatmap-panel">
            <div className="heatmap-header-row">
              <div className="heatmap-title-group">
                <Calendar size={16} className="text-cyan-400" />
                <div>
                  <h3 className="heatmap-heading">
                    {calendarModel.totalInRange} contributions{' '}
                    <span className="heatmap-period-label">
                      {selectedPeriod === 'recent' ? 'in the last 12 months' : `in ${selectedPeriod}`}
                    </span>
                  </h3>
                  <p className="heatmap-subinfo font-mono">
                    {hoveredDay
                      ? `${hoveredDay.count} contribution${hoveredDay.count === 1 ? '' : 's'} on ${formatReadableDate(hoveredDay.date)}`
                      : `${calendarModel.activeDays} active coding days · Hover or tap any square to inspect`}
                  </p>
                </div>
              </div>

              {/* Year Filter Tabs */}
              <div className="heatmap-year-tabs" role="tablist" aria-label="Contribution Year Filter">
                {availableYears.map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    className={`heatmap-year-btn font-mono ${selectedPeriod === yr ? 'active' : ''}`}
                    onClick={() => {
                      soundFx.playPop();
                      setSelectedPeriod(yr);
                      setHoveredDay(null);
                    }}
                  >
                    {yr}
                    <span className="year-count">{contribData?.total?.[yr] ?? 0}</span>
                  </button>
                ))}
                <button
                  type="button"
                  className={`heatmap-year-btn font-mono ${selectedPeriod === 'recent' ? 'active' : ''}`}
                  onClick={() => {
                    soundFx.playPop();
                    setSelectedPeriod('recent');
                    setHoveredDay(null);
                  }}
                >
                  Last 12m
                </button>
              </div>
            </div>

            {/* Scrollable Calendar Grid */}
            <div className="heatmap-scroll-hint font-mono">← Swipe calendar to view full year →</div>
            <div className="heatmap-scroll-container">
              <div className="heatmap-calendar-inner">
                {/* Month Headers Row */}
                <div className="heatmap-months-row font-mono" style={{ gridTemplateColumns: `28px repeat(${calendarModel.weeks.length}, 13px)` }}>
                  <span />
                  {calendarModel.weeks.map((_, colIdx) => {
                    const m = calendarModel.monthLabels.find((item) => item.colIdx === colIdx);
                    return (
                      <span key={colIdx} className="heatmap-month-cell">
                        {m ? m.label : ''}
                      </span>
                    );
                  })}
                </div>

                {/* Grid Body: Day labels + 53 Week Columns */}
                <div className="heatmap-grid-wrap">
                  <div className="heatmap-weekdays-col font-mono">
                    <span />
                    <span>Mon</span>
                    <span />
                    <span>Wed</span>
                    <span />
                    <span>Fri</span>
                    <span />
                  </div>

                  <div className="heatmap-weeks-grid">
                    {calendarModel.weeks.map((week, wIdx) => (
                      <div key={wIdx} className="heatmap-week-col">
                        {week.map((day) => (
                          <button
                            key={day.date}
                            type="button"
                            className={`heatmap-day-cell level-${day.inRange ? day.level : 'out'}`}
                            aria-label={`${day.count} contributions on ${day.date}`}
                            title={
                              day.inRange
                                ? `${day.count} contribution${day.count === 1 ? '' : 's'} on ${formatReadableDate(day.date)}`
                                : ''
                            }
                            onMouseEnter={() => day.inRange && setHoveredDay(day)}
                            onFocus={() => day.inRange && setHoveredDay(day)}
                            onClick={() => {
                              if (day.inRange) {
                                soundFx.playHover();
                                setHoveredDay(day);
                              }
                            }}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Heatmap Footer Legend */}
            <div className="heatmap-footer-row">
              <span className="heatmap-streak-note font-mono">
                <CheckCircle2 size={13} className="text-emerald-400" />
                {calendarModel.bestDay.count > 0
                  ? `Highest day: ${calendarModel.bestDay.count} commits (${formatReadableDate(calendarModel.bestDay.date)})`
                  : 'All commits verified via GitHub'}
              </span>

              <div className="heatmap-legend font-mono">
                <span>Less</span>
                <span className="heatmap-day-cell level-0 legend-box" />
                <span className="heatmap-day-cell level-1 legend-box" />
                <span className="heatmap-day-cell level-2 legend-box" />
                <span className="heatmap-day-cell level-3 legend-box" />
                <span className="heatmap-day-cell level-4 legend-box" />
                <span>More</span>
              </div>
            </div>
          </div>

          {/* ================= 3. Language Distribution Bar ================= */}
          <div className="github-languages-panel">
            <div className="languages-header font-mono">
              <Code2 size={15} className="text-cyan-400" />
              <span>REPOSITORY LANGUAGE DISTRIBUTION ({repos.length} REPOS)</span>
            </div>
            <div className="languages-progress-track">
              {languageStats.map((lang) => (
                <div
                  key={lang.name}
                  className="languages-progress-segment"
                  style={{ width: `${Math.max(lang.pct, 3)}%`, backgroundColor: lang.color }}
                  title={`${lang.name}: ${lang.count} repos (${lang.pct}%)`}
                />
              ))}
            </div>
            <div className="languages-legend-list">
              {languageStats.map((lang) => (
                <button
                  key={lang.name}
                  type="button"
                  className={`lang-legend-chip font-mono ${selectedLang === lang.name ? 'active' : ''}`}
                  onClick={() => {
                    soundFx.playPop();
                    setSelectedLang(selectedLang === lang.name ? 'All' : lang.name);
                  }}
                >
                  <span className="lang-color-dot" style={{ backgroundColor: lang.color }} />
                  <span>{lang.name}</span>
                  <span className="lang-count">{lang.count}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* ================= 4. All Public Repositories Explorer ================= */}
        <div className="github-repos-explorer">
          <div className="repos-explorer-header">
            <div>
              <h3 className="repos-explorer-title">
                <GitBranch size={20} className="text-cyan-400" />
                All Project Repositories
                <span className="repos-count-badge font-mono">{filteredRepos.length}</span>
              </h3>
              <p className="repos-explorer-sub">
                Every public repository from <span className="font-mono">github.com/{GITHUB_USERNAME}</span> — filter by stack, search keywords, or launch live Vercel demos.
              </p>
            </div>

            <a
              href={`https://github.com/${GITHUB_USERNAME}?tab=repositories`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-modern btn-outline-glass btn-sm"
              onClick={() => soundFx.playPop()}
            >
              <Github size={15} /> Open GitHub Profile
            </a>
          </div>

          {/* Search, Live-Only Toggle & Sort Controls */}
          <div className="repos-controls-bar">
            <div className="portfolio-search-box repos-search-wrap">
              <Search size={16} className="search-icon" />
              <input
                type="text"
                className="search-input"
                placeholder="Filter repositories by name, language, or keyword..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="search-clear-btn"
                  onClick={() => {
                    soundFx.playPop();
                    setSearchQuery('');
                  }}
                  aria-label="Clear repository search"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="repos-filter-actions">
              <button
                type="button"
                className={`repo-live-filter-btn font-mono ${liveOnly ? 'active' : ''}`}
                onClick={() => {
                  soundFx.playPop();
                  setLiveOnly((prev) => !prev);
                }}
              >
                <Sparkles size={13} /> Live Hosted ({liveDeployedCount})
              </button>

              <select
                className="repo-sort-select font-mono"
                value={sortBy}
                onChange={(e) => {
                  soundFx.playPop();
                  setSortBy(e.target.value);
                }}
                aria-label="Sort repositories"
              >
                <option value="pushed">Sort: Recently Active</option>
                <option value="stars">Sort: Most Starred</option>
                <option value="name">Sort: Name (A–Z)</option>
              </select>
            </div>
          </div>

          {/* Language Pills Row */}
          <div className="repos-lang-filter-row">
            <button
              type="button"
              className={`quick-tag-pill ${selectedLang === 'All' ? 'active' : ''}`}
              onClick={() => {
                soundFx.playPop();
                setSelectedLang('All');
              }}
            >
              All Repos <span className="tag-count font-mono">{repos.length}</span>
            </button>
            {languageStats.map((lang) => (
              <button
                key={lang.name}
                type="button"
                className={`quick-tag-pill ${selectedLang === lang.name ? 'active' : ''}`}
                onClick={() => {
                  soundFx.playPop();
                  setSelectedLang(selectedLang === lang.name ? 'All' : lang.name);
                }}
              >
                <span className="lang-color-dot sm" style={{ backgroundColor: lang.color }} />
                {lang.name} <span className="tag-count font-mono">{lang.count}</span>
              </button>
            ))}
          </div>

          {/* Repositories Grid */}
          {filteredRepos.length > 0 ? (
            <div className="github-repos-grid">
              {filteredRepos.map((repo) => {
                const lang = getRepoLanguage(repo);
                const langColor = LANGUAGE_COLORS[lang] || '#94a3b8';
                const desc =
                  repo.description ||
                  repoDescriptionsFallback[repo.name] ||
                  'Open-source software engineering repository by Usman Ali.';
                const hasLive = Boolean(repo.homepage && repo.homepage.trim());

                return (
                  <TiltCard key={repo.id || repo.name} maxTilt={4} scale={1.015} className="repo-card-tilt">
                    <article className="repo-card border-beam-card">
                      <div className="repo-card-top">
                        <div className="repo-name-row">
                          <FolderGit2 size={16} className="text-cyan-400 shrink-0" />
                          <a
                            href={repo.html_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="repo-name-link"
                            onClick={() => soundFx.playPop()}
                          >
                            {repo.name}
                          </a>
                        </div>
                        {hasLive && (
                          <span className="badge-live-pulse shrink-0">
                            <span className="pulse-indicator" /> Live
                          </span>
                        )}
                      </div>

                      <p className="repo-desc">{desc}</p>

                      <div className="repo-meta-strip font-mono">
                        <span className="repo-lang-badge">
                          <span className="lang-color-dot" style={{ backgroundColor: langColor }} />
                          {lang}
                        </span>
                        <span className="repo-stat-pill" title="GitHub Stars">
                          <Star size={12} /> {repo.stargazers_count ?? 0}
                        </span>
                        <span className="repo-stat-pill" title="GitHub Forks">
                          <GitFork size={12} /> {repo.forks_count ?? 0}
                        </span>
                        <span className="repo-updated-pill">{formatRepoDate(repo.pushed_at)}</span>
                      </div>

                      <div className="repo-card-actions">
                        <a
                          href={repo.html_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-link-action"
                          onClick={() => soundFx.playPop()}
                        >
                          <Github size={13} /> View Repo
                        </a>
                        {hasLive && (
                          <a
                            href={repo.homepage}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-link-action demo"
                            onClick={() => soundFx.playPop()}
                          >
                            <ExternalLink size={13} /> Live App
                          </a>
                        )}
                      </div>
                    </article>
                  </TiltCard>
                );
              })}
            </div>
          ) : (
            <div className="portfolio-empty-state">
              <Github size={40} className="text-cyan-400 mb-2" />
              <h4>No repositories match your filter</h4>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1rem' }}>
                Try clearing the search query or language filter to view all {repos.length} repositories.
              </p>
              <button
                type="button"
                className="btn-modern btn-primary-glow btn-sm"
                onClick={() => {
                  soundFx.playPop();
                  setSelectedLang('All');
                  setLiveOnly(false);
                  setSearchQuery('');
                }}
              >
                Show All {repos.length} Repositories
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

