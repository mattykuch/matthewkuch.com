// Old Leaders, Young Continent: a beeswarm of Africa's leaders, one face per country.
// Each view places every leader on a number line (age, years in power, or years in power
// minus the country's median age). d3.forceSimulation packs the circles so none overlap.
// Layouts are computed once, up front, so switching tabs is a smooth, repeatable glide.
// Data comes from data.js (built by data/build-data.mjs).

const LEADERS = window.LEADERS;
const META = window.META;
const N = LEADERS.length;
const fmt1 = d3.format(".1f");
const TEAL = "#0f766e", AMBER = "#b45309", SLATE = "#16303d"; // site theme (brand.scss)
const half = v => { const r = Math.round(v * 2) / 2; return Number.isInteger(r) ? String(r) : `${Math.floor(r)}½`; };
const byIso = new Map(LEADERS.map(d => [d.iso3, d]));

d3.select("#africa-median").text(half(META.africaMedian));
d3.select("#n-leaders").text(N);
d3.selectAll(".asof").text(META.asOfLabel);
d3.select("#caveats").selectAll("li").data(META.caveats).join("li").html(d => d);

// ---------- Text helpers (wording reviewed in the audit) ----------
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const count = f => LEADERS.filter(f).length;
const oldest = [...LEADERS].sort((a, b) => b.age - a.age)[0];
const youngest = [...LEADERS].sort((a, b) => a.age - b.age)[0];
const longest = [...LEADERS].sort((a, b) => b.years - a.years)[0];
const ageText = d => `aged ${d.age}${d.ageApprox ? "*" : ""}`;
const yearsText = d => d.years < 1 ? "under 1 year" : plural(Math.floor(d.years), "year");
const ROUTE_LABEL = { "Coup or military takeover": "by force (coup, rebellion or war)", "Appointed/transitional": "appointed or transitional", "Hereditary monarch": "hereditary monarch", "Elected": "elected", "Succession": "succession" };
const routeLabel = r => ROUTE_LABEL[r] || r;
const margin = d => d.years - d.median; // > 0: most citizens born under this leader

// ---------- The four views ----------
const ROUTES = ["Elected", "Succession", "Appointed/transitional", "Coup or military takeover", "Hereditary monarch"]
  .filter(r => LEADERS.some(d => d.route === r));
const ROUTE_ROW = { "Elected": "Elected", "Succession": "Succession", "Appointed/transitional": "Transition", "Coup or military takeover": "By force", "Hereditary monarch": "Hereditary" };

const VIEWS = {
  age: {
    value: d => d.age, domain: [0, 100], unit: "Age",
    ticks: [0, 20, 40, 60, 80, 100],
    refs: () => [{ v: META.africaMedian, label: `Typical African: ${half(META.africaMedian)}`, cls: "ref-citizen" }],
    gap: () => ({ from: META.africaMedian, to: youngest.age, label: `No leader under ${youngest.age}` }),
    title: () => `${count(d => d.age >= 60)} of ${N} leaders are 60 or older. The typical African is ${half(META.africaMedian)}.`,
    sub: () => `Oldest: ${oldest.name} (${oldest.country}), ${oldest.age}. Youngest: ${youngest.name} (${youngest.country}), ${youngest.age}. Median leader age: ${Math.round(d3.median(LEADERS, d => d.age))}.`,
  },
  route: {
    value: d => d.years, domain: [0, 50], unit: "Years in power",
    ticks: [0, 10, 20, 30, 40, 50],
    group: d => d.route, groups: ROUTES,
    title: () => {
      const e = count(d => d.route === "Elected"), c = count(d => d.route === "Coup or military takeover");
      return `${e} of ${N} leaders came to power through an election. ${c} took it by force.`;
    },
    sub: () => `How each leader's current spell began, set against how long they have held power. ${count(d => d.route === "Coup or military takeover" && d.laterElected)} of the ${count(d => d.route === "Coup or military takeover")} who took power by force have since won a vote.`,
  },
  tenure: {
    value: d => d.years, domain: [0, 50], unit: "Years in power",
    ticks: [0, 10, 20, 30, 40, 50],
    refs: () => [{ v: 20, label: "20 years", cls: "ref-soft" }],
    title: () => `${plural(count(d => d.years >= 20), "leader")} ${count(d => d.years >= 20) === 1 ? "has" : "have"} been in power for 20 years or more.`,
    sub: () => `Longest: ${longest.name} (${longest.country}), in power since ${longest.tookOfficeYear}: ${Math.floor(longest.years)} years.`,
  },
  known: {
    value: margin, domain: [-40, 30], unit: "Years in power minus the country's median age",
    ticks: [-40, -30, -20, -10, 0, 10, 20, 30],
    refs: () => [{ v: 0, label: "", cls: "ref-zero" }],
    sides: ["← Most citizens were born before this leader", "Most born under this leader →"],
    title: () => `In ${count(d => d.knownNoOther)} countries, more than half the people alive were born after their leader took power.`,
    sub: () => { const k = LEADERS.filter(d => d.knownNoOther).sort((a, b) => margin(b) - margin(a)); return `Right of the line, the leader has held power for longer than the country's median age: ${k.map(d => d.country).join(", ")}.`; },
  },
};

// ---------- Geometry ----------
// Desktop: the number line runs left to right. Phone: it runs top to bottom.
const isMobile = window.matchMedia("(max-width: 560px)").matches;
const R = isMobile ? 13 : 22;              // circle radius
// Desktop: the chart breaks out of the text column (see #chart in style.css) and uses the
// screen width, up to 1240px. A longer number line lets the swarm spread sideways, so it stays
// short enough to see whole without scrolling.
const CHART_PX = document.getElementById("chart").clientWidth;
const W = isMobile ? 400 : Math.round(Math.max(780, Math.min(1240, CHART_PX)));
const LEN = isMobile ? 860 : W - 100;      // length of the number line
const PAD0 = isMobile ? 46 : 40;           // space before the line starts (labels)
const CROSS = isMobile ? 290 : 200;        // minimum room for a single swarm across the line

// Lay out one view: returns positions (main = along the line, cross = across it) and group centres.
function layout(key) {
  const v = VIEWS[key];
  // Grouped view on desktop: slightly smaller faces and row names in a left margin, so it fits on screen
  const compact = !!v.groups && !isMobile;
  const r = compact ? Math.round(R * 0.8) : R;
  const gutter = compact ? 130 : 0;
  const scale = d3.scaleLinear().domain(v.domain).range([PAD0 + gutter, PAD0 + LEN]).clamp(true);
  const groups = v.groups || [null];
  const nodes = LEADERS.map(d => ({ iso3: d.iso3, g: v.group ? v.group(d) : null, main: scale(v.value(d)), cross: 0 }));
  // Pack each group separately, then stack the groups.
  const centres = new Map();
  let offset = 0;
  for (const g of groups) {
    const members = nodes.filter(n => n.g === g);
    members.forEach(n => { n.x = n.main; n.y = 0; });
    const sim = d3.forceSimulation(members)
      .force("x", d3.forceX(n => n.main).strength(1))
      .force("y", d3.forceY(0).strength(0.06))
      .force("collide", d3.forceCollide(r + 1.2).iterations(3))
      .stop();
    for (let i = 0; i < 320; i++) sim.tick();
    const lo = d3.min(members, n => n.y) - r, hi = d3.max(members, n => n.y) + r;
    const pad = v.groups ? (compact ? 6 : 30) : 0; // room for the row label (above the row on phones)
    members.forEach(n => { n.main = n.x; n.cross = offset + pad - lo + n.y; });
    centres.set(g, { start: offset, label: offset + 12, mid: offset + pad - lo, end: offset + pad + (hi - lo) });
    offset += pad + (hi - lo) + (v.groups ? (compact ? 10 : 18) : 0);
  }
  const span = v.groups ? offset : Math.max(CROSS, offset);
  // Centre a single swarm in its band
  if (!v.groups) { const shift = (span - offset) / 2; nodes.forEach(n => n.cross += shift); centres.get(null).mid += shift; }
  return { r, gutter, v, scale, nodes: new Map(nodes.map(n => [n.iso3, n])), centres, span };
}

const LAYOUTS = Object.fromEntries(Object.keys(VIEWS).map(k => [k, layout(k)]));
const TOP = 38;                                        // room above the swarm (reference labels)
const SPAN = d3.max(Object.values(LAYOUTS), l => l.span); // tallest view (used on phones)
const AXIS = 46;                                       // room for the axis and its title
// Map (main, cross) to screen (x, y)
const toXY = (main, cross) => isMobile ? [TOP + cross + 40, main] : [main, TOP + cross];
// Phone: a view whose swarm is wider than the screen (the route rows) gets a wider drawing, scaled to fit
const widthOf = L => isMobile ? Math.max(W, TOP + 40 + L.span + 8) : W;
const WIDTH = widthOf(LAYOUTS.age);
// Desktop: each view gets its own height; phone: the line is vertical so height is fixed
const heightOf = L => isMobile ? PAD0 + LEN + 40 : TOP + L.span + AXIS;
const HEIGHT = heightOf(LAYOUTS.age);

// ---------- SVG scaffolding ----------
const svg = d3.select("#chart").append("svg").attr("viewBox", `0 0 ${WIDTH} ${HEIGHT}`)
  .attr("role", "group").attr("aria-label", "Beeswarm chart: one circle per African leader, showing a photo. Tab to a circle and press Enter to see that country below.");
const defs = svg.append("defs");
defs.append("clipPath").attr("id", "face").append("circle").attr("r", R);
const axisLayer = svg.append("g").attr("class", "axis");
const refLayer = svg.append("g");
const groupLayer = svg.append("g");
const nodeLayer = svg.append("g");
const selLayer = svg.append("g").style("pointer-events", "none");
const tip = d3.select("#tip");

let current = "age";
let selected = "UGA";

// One <g> per leader: photo clipped to a circle, or initials if there is no free photo.
const initials = name => name.replace(/\(.*?\)/g, "").split(/\s+/).filter(w => /^[A-ZÀ-Ý]/.test(w)).map(w => w[0]).filter((c, i, a) => i === 0 || i === a.length - 1).join("");
const nodes = nodeLayer.selectAll("g.leader").data(LEADERS, d => d.iso3).join("g")
  .attr("class", "leader")
  .attr("tabindex", 0).attr("role", "button")
  .attr("aria-label", d => `${d.country}: ${d.name}, ${ageText(d)}, in power ${yearsText(d)}, took power ${routeLabel(d.route)}`)
  .on("mousemove", (e, d) => showTip(e, d))
  .on("mouseleave", () => tip.style("opacity", 0))
  .on("click", (e, d) => select(d.iso3))
  .on("keydown", (e, d) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(d.iso3); } });
nodes.append("circle").attr("class", "face-bg").attr("r", R);
nodes.filter(d => !d.photo).append("text").attr("class", "initials").attr("text-anchor", "middle").attr("dy", "0.35em")
  .attr("font-size", R * 0.8).text(d => initials(d.name));
nodes.filter(d => d.photo).append("image")
  .attr("href", d => d.photo).attr("x", -R).attr("y", -R).attr("width", 2 * R).attr("height", 2 * R)
  .attr("preserveAspectRatio", d => `xMidY${d.photoAlign || "Min"} slice`).attr("clip-path", "url(#face)");
nodes.append("circle").attr("class", "ring").attr("r", R);

// ---------- Draw a view ----------
function draw(key, animate = true) {
  current = key;
  const L = LAYOUTS[key], v = L.v;
  const t = svg.transition().duration(animate ? 900 : 0).ease(d3.easeCubicInOut);
  d3.select("#action-title").text(v.title());
  d3.select("#action-sub").text(v.sub());

  // Axis: ticks, faint gridlines across the swarm, title
  const VW = widthOf(L);
  svg.transition(t).attr("viewBox", `0 0 ${VW} ${heightOf(L)}`);
  const crossEnd = isMobile ? VW - 6 : TOP + L.span;
  const crossStart = isMobile ? TOP + 30 : TOP - 6;
  const ticks = v.ticks.map(tv => ({ tv, p: L.scale(tv) }));
  axisLayer.selectAll("g.tick").data(ticks, d => d.tv).join(
    enter => { const g = enter.append("g").attr("class", "tick").attr("opacity", 0); g.append("line"); g.append("text"); return g; },
    update => update,
    exit => exit.transition(t).attr("opacity", 0).remove()
  ).call(g => {
    g.select("line").attr("x1", d => isMobile ? crossStart : d.p).attr("x2", d => isMobile ? crossEnd : d.p)
      .attr("y1", d => isMobile ? d.p : crossStart).attr("y2", d => isMobile ? d.p : crossEnd);
    g.select("text").attr("x", d => isMobile ? crossStart - 6 : d.p).attr("y", d => isMobile ? d.p : crossEnd + 18)
      .attr("text-anchor", isMobile ? "end" : "middle").attr("dy", isMobile ? "0.35em" : 0).text(d => d.tv);
    g.transition(t).attr("opacity", 1);
  });
  axisLayer.selectAll("text.axis-title").data([v.unit]).join("text").attr("class", "axis-title")
    .attr("text-anchor", isMobile ? "start" : "middle")
    .attr("x", isMobile ? 4 : PAD0 + LEN / 2).attr("y", isMobile ? 16 : crossEnd + 40).text(d => d);

  // Reference lines (typical African, 20 years, zero) and the empty "gap"
  const refs = v.refs ? v.refs() : [];
  refLayer.selectAll("g.ref").data(refs, d => d.cls).join(
    enter => { const g = enter.append("g").attr("class", d => "ref " + d.cls).attr("opacity", 0); g.append("line"); g.append("text"); return g; },
    update => update,
    exit => exit.transition(t).attr("opacity", 0).remove()
  ).call(g => {
    g.select("line").attr("x1", d => isMobile ? crossStart : L.scale(d.v)).attr("x2", d => isMobile ? crossEnd : L.scale(d.v))
      .attr("y1", d => isMobile ? L.scale(d.v) : crossStart - 18).attr("y2", d => isMobile ? L.scale(d.v) : crossEnd);
    g.select("text").attr("x", d => isMobile ? crossEnd : L.scale(d.v)).attr("y", d => isMobile ? L.scale(d.v) - 6 : crossStart - 24)
      .attr("text-anchor", isMobile ? "end" : "middle").text(d => d.label);
    g.transition(t).attr("opacity", 1);
  });
  const gap = v.gap ? [v.gap()] : [];
  refLayer.selectAll("g.gap").data(gap).join(
    enter => { const g = enter.append("g").attr("class", "gap").attr("opacity", 0); g.append("rect"); g.append("text"); return g; },
    update => update,
    exit => exit.transition(t).attr("opacity", 0).remove()
  ).call(g => {
    const a = L.scale(gap[0]?.from ?? 0) + 3, b = L.scale(gap[0]?.to ?? 0) - R - 3;
    const mid = isMobile ? (crossStart + crossEnd) / 2 : TOP + 26;
    g.select("rect").attr("x", isMobile ? crossStart : a).attr("y", isMobile ? a : TOP + 8)
      .attr("width", isMobile ? crossEnd - crossStart : Math.max(0, b - a)).attr("height", isMobile ? Math.max(0, b - a) : L.span - 16).attr("rx", 6);
    g.select("text").attr("x", isMobile ? mid : (a + b) / 2).attr("y", isMobile ? (a + b) / 2 : mid).attr("dy", "0.35em")
      .attr("text-anchor", "middle").text(null)
      .selectAll("tspan").data(d => isMobile ? [d.label] : d.label.split(/ (?=under)/)).join("tspan")
      .attr("x", isMobile ? mid : (a + b) / 2).attr("dy", (d, i) => i ? "1.2em" : 0).text(d => d);
    g.transition(t).attr("opacity", 1);
  });

  // Side labels for the "born under" view
  const sides = v.sides ? v.sides.map((s, i) => ({ s, i })) : [];
  refLayer.selectAll("text.side").data(sides, d => d.i).join("text").attr("class", d => "side side-" + d.i)
    .attr("text-anchor", d => isMobile ? "start" : (d.i ? "start" : "end"))
    .attr("x", d => isMobile ? crossStart : L.scale(0) + (d.i ? 8 : -8))
    .attr("y", d => isMobile ? L.scale(0) + (d.i ? 18 : -10) : crossStart - 24).text(d => d.s);

  // Row labels for grouped views
  const rows = v.groups ? v.groups.map(gname => ({ g: gname, c: L.centres.get(gname), n: count(d => v.group(d) === gname) })) : [];
  groupLayer.selectAll("g.row").data(rows, d => d.g).join(
    enter => { const g = enter.append("g").attr("class", "row").attr("opacity", 0); g.append("text").attr("class", "row-label"); g.append("line").attr("class", "row-rule"); return g; },
    update => update,
    exit => exit.transition(t).attr("opacity", 0).remove()
  ).call(g => {
    g.select("text").attr("x", d => isMobile ? TOP + d.c.mid + 40 : PAD0).attr("y", d => isMobile ? 34 : TOP + d.c.mid).attr("dy", isMobile ? 0 : "0.35em")
      .attr("text-anchor", isMobile ? "middle" : "start")
      .text(d => isMobile ? `${ROUTE_ROW[d.g]} ${d.n}` : `${ROUTE_ROW[d.g]} · ${d.n}`);
    g.select("line").attr("x1", d => isMobile ? TOP + d.c.end + 49 : PAD0).attr("x2", d => isMobile ? TOP + d.c.end + 49 : PAD0 + LEN)
      .attr("y1", d => isMobile ? 40 : TOP + d.c.end + 5).attr("y2", d => isMobile ? HEIGHT : TOP + d.c.end + 5)
      .attr("opacity", (d, i) => i === rows.length - 1 ? 0 : 1);
    g.transition(t).attr("opacity", 1);
  });

  // Resize the faces if this view uses a different radius
  const r = L.r;
  defs.select("clipPath circle").transition(t).attr("r", r);
  nodes.selectAll("circle.face-bg, circle.ring").transition(t).attr("r", r);
  nodes.selectAll("image").transition(t).attr("x", -r).attr("y", -r).attr("width", 2 * r).attr("height", 2 * r);
  nodes.selectAll("text.initials").transition(t).attr("font-size", r * 0.8);

  // Move the faces
  nodes.transition(t).attr("transform", d => { const n = L.nodes.get(d.iso3); const [x, y] = toXY(n.main, n.cross); return `translate(${x},${y})`; });
  drawSelection(t);
}

function drawSelection(t) {
  const n = LAYOUTS[current].nodes.get(selected);
  const [x, y] = toXY(n.main, n.cross);
  nodes.classed("selected", d => d.iso3 === selected);
  nodes.filter(d => d.iso3 === selected).raise();
  selLayer.selectAll("text.sel-name").data([byIso.get(selected)]).join("text").attr("class", "sel-name").attr("text-anchor", "middle")
    .text(d => d.country)
    .transition(t).attr("x", x).attr("y", y - LAYOUTS[current].r - 6);
}

function showTip(e, d) {
  tip.style("opacity", 1)
    .style("left", Math.min(e.clientX + 14, window.innerWidth - 250) + "px")
    .style("top", e.clientY + 14 + "px")
    .html(`<b>${d.name}</b><br>${d.country} · ${ageText(d)}<br>In power ${yearsText(d)} · typical citizen ${fmt1(d.median)}`);
}

// ---------- Country card ----------
const pick = d3.select("#country-pick");
pick.selectAll("option").data([...LEADERS].sort((a, b) => d3.ascending(a.country, b.country)))
  .join("option").attr("value", d => d.iso3).text(d => d.country);
pick.on("change", function () { select(this.value); });

function select(iso) {
  selected = iso;
  pick.property("value", iso);
  renderCard(byIso.get(iso));
  drawSelection(svg.transition().duration(350));
}

function renderCard(d) {
  const max = 100;
  const gap = d.age - d.median;
  const yrs = Math.floor(d.years);
  const verdict = d.knownNoOther
    ? `${d.name} has led ${d.country} for ${yrs} years, longer than its typical citizen has been alive (${fmt1(d.median)} years). <b>More than half of the people in ${d.country} were born after this leader took power, so they have never lived under anyone else.</b>`
    : yrs < 1
      ? `${d.name} took office less than a year ago.`
      : `${d.name} has led ${d.country} for ${yrs} ${yrs === 1 ? "year" : "years"}. Its typical citizen is ${fmt1(d.median)}, so most people there were born before this leader took office.`;
  const photo = d.photo
    ? `<img class="card-photo" src="${d.photo}" alt="${d.name}" style="object-position: center ${d.photoAlign === "Mid" ? "center" : "top"}">`
    : `<div class="card-photo initials-big">${initials(d.name)}</div>`;
  d3.select("#card-body").html(`
    <div class="card-top">${photo}<div><h3>${d.country}</h3><p class="who">${d.name}, ${d.title}</p></div></div>
    <div class="bars">
      <span>Leader's age</span><div class="bar leader" style="width:${(d.age / max) * 100}%"></div><span class="bar-num">${d.age}${d.ageApprox ? "*" : ""}</span>
      <span>Typical citizen</span><div class="bar citizen" style="width:${(d.median / max) * 100}%"></div><span class="bar-num">${fmt1(d.median)}</span>
    </div>
    <p class="verdict">The leader is <b>${Math.round(gap)} years older</b> than the typical citizen. ${verdict}</p>
    <p class="meta">Born ${d.bornLabel}${d.ageApprox ? " (*birth date not certain)" : ""} · In power since ${d.tookOfficeLabel} · Took power: ${routeLabel(d.route)}${d.laterElected ? ", later won a vote" : ""}${d.earlier ? ` · Earlier spell: ${d.earlier}` : ""}</p>
    ${d.photo ? `<p class="photo-credit">Photo: ${d.photoCredit}</p>` : ""}`);
}

// ---------- Photo credits list ----------
d3.select("#photo-credits").selectAll("li").data(LEADERS.filter(d => d.photo)).join("li")
  .html(d => `${d.name}: ${d.photoCredit}`);
d3.select("#no-photo").text(LEADERS.filter(d => !d.photo).map(d => d.name).join(", ") || "none");

// ---------- Start ----------
d3.selectAll('input[name="view"]').on("change", function () { draw(this.value); history.replaceState(null, "", location.search + "#" + this.value); });
const startView = Object.keys(VIEWS).find(k => "#" + k === location.hash) || "age";
d3.select(`input[value="${startView}"]`).property("checked", true);
const startIso = (new URLSearchParams(location.search).get("country") || "UGA").toUpperCase();
selected = byIso.has(startIso) ? startIso : (byIso.has("UGA") ? "UGA" : LEADERS[0].iso3);
draw(startView, false);
// Layouts are computed for one width; if the window is resized a lot, rebuild by reloading (tab is kept in the URL)
let resizeTimer;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const nowMobile = window.matchMedia("(max-width: 560px)").matches;
    const nowW = document.getElementById("chart").clientWidth;
    if (nowMobile !== isMobile || (!isMobile && Math.abs(Math.max(780, Math.min(1240, nowW)) - W) > 120)) location.reload();
  }, 400);
});
select(selected);
