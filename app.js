// ============================================================
// Pickup Soccer Team Balancer
// Big idea: keep all players in one array, and whenever it
// changes, redraw the page from that array.
// ============================================================

// ---------- The data ----------
// Each player looks like: { name: "Sam", skill: 4 }
let players = [];

// ---------- Grab the page elements we need ----------
const form = document.getElementById("player-form");
const nameInput = document.getElementById("player-name");
const skillSelect = document.getElementById("player-skill");
const playerList = document.getElementById("player-list");
const playerCount = document.getElementById("player-count");
const emptyNote = document.getElementById("empty-note");
const teamCountSelect = document.getElementById("team-count");
const makeTeamsButton = document.getElementById("make-teams");
const message = document.getElementById("message");
const teamsArea = document.getElementById("teams");
const copyButton = document.getElementById("copy-teams");
const clearAllButton = document.getElementById("clear-all");

// The most recent teams we made (so the Copy button knows what to copy)
let lastTeams = [];

// Tap-to-swap: which player is picked right now (or null if none),
// written as { team: 0, index: 2 } = Team 1's third player
let selectedSpot = null;
// The two players that just traded places (so they can flash)
let justSwapped = [];

// ---------- Helper functions ----------

// Five tappable stars for a player in the list. The first `skill` stars
// are lit (gold). Tapping a star sets the skill: tap the 4th star → skill 4.
function makeStarPicker(player, index) {
  const box = document.createElement("span");
  box.className = "stars";
  box.setAttribute("role", "group"); // tells screen readers these 5 belong together
  box.setAttribute("aria-label", `${player.name}'s skill`);

  for (let value = 1; value <= 5; value++) {
    const star = document.createElement("button");
    star.type = "button";
    star.className = value <= player.skill ? "star on" : "star";
    star.textContent = "★";
    star.title = `Set skill to ${value}`;
    star.setAttribute("aria-label", value === 1 ? "1 star" : `${value} stars`);
    star.setAttribute("aria-pressed", value === player.skill);
    star.addEventListener("click", () => setSkill(index, value));
    box.append(star);
  }
  return box;
}

// Change a player's skill, save it, and redraw
function setSkill(index, skill) {
  if (players[index].skill === skill) {
    return; // nothing changed
  }
  players[index].skill = skill;
  savePlayers();
  renderPlayers();

  // If teams are on screen, they hold these same player objects, so just
  // add up each team's total again and redraw (no reshuffle)
  if (lastTeams.length > 0) {
    lastTeams.forEach((team) => {
      team.total = team.players.reduce((sum, p) => sum + p.skill, 0);
    });
    renderTeams(lastTeams, false);
  }
}

// Show an error message (or clear it by passing "")
function showMessage(text) {
  message.textContent = text;
}

// Mix up an array randomly (the "Fisher–Yates shuffle")
function shuffle(array) {
  const copy = [...array]; // work on a copy so we don't change the original
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]]; // swap two items
  }
  return copy;
}

// ---------- Saving players in the browser (localStorage) ----------
// localStorage only stores text, so we turn the array into text
// with JSON.stringify, and back into an array with JSON.parse.

const STORAGE_KEY = "soccer-players";

function savePlayers() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(players));
}

function loadPlayers() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === null) {
    return []; // nothing saved yet
  }
  try {
    return JSON.parse(saved);
  } catch (error) {
    return []; // saved text was broken, so start fresh
  }
}

// ---------- Adding and removing players ----------

function addPlayer(name, skill) {
  name = name.trim(); // remove extra spaces at the start/end

  if (name === "") {
    showMessage("Please enter a name.");
    return;
  }

  // Don't allow the same name twice (ignoring upper/lower case)
  const alreadyThere = players.some(
    (p) => p.name.toLowerCase() === name.toLowerCase()
  );
  if (alreadyThere) {
    showMessage(`"${name}" is already on the list.`);
    return;
  }

  players.push({ name: name, skill: skill });
  savePlayers();
  showMessage("");
  renderPlayers();
}

function removePlayer(index) {
  players.splice(index, 1); // remove 1 item at that position
  savePlayers();
  renderPlayers();
}

// Rebuild the player list on the page from the `players` array
function renderPlayers() {
  playerList.innerHTML = ""; // clear the old list

  players.forEach((player, index) => {
    const li = document.createElement("li");

    // A small gray circle with the player's initials
    const avatar = document.createElement("span");
    avatar.className = "avatar";
    avatar.textContent = getInitials(player.name);

    const nameSpan = document.createElement("span");
    nameSpan.className = "name";
    nameSpan.textContent = player.name; // textContent = safe, shows as plain text

    const starSpan = makeStarPicker(player, index);

    const removeButton = document.createElement("button");
    removeButton.className = "remove";
    removeButton.textContent = "✕";
    removeButton.title = "Remove " + player.name;
    removeButton.setAttribute("aria-label", "Remove " + player.name); // for screen readers
    removeButton.addEventListener("click", () => removePlayer(index));

    li.append(avatar, nameSpan, starSpan, removeButton);
    playerList.append(li);
  });

  playerCount.textContent = players.length;
  // Show the "No players yet" note only when the list is empty
  emptyNote.hidden = players.length > 0;
  // Show the "Clear All" button only when there's something to clear
  clearAllButton.hidden = players.length === 0;
}

function clearAllPlayers() {
  // confirm() shows a pop-up with OK / Cancel and gives back true or false
  const sure = confirm(`Remove all ${players.length} players? This can't be undone.`);
  if (!sure) {
    return; // they pressed Cancel, so do nothing
  }

  players = [];
  savePlayers();
  renderPlayers();

  // The old teams don't make sense anymore, so clear them too
  lastTeams = [];
  selectedSpot = null;
  justSwapped = [];
  editingTeam = null;
  teamsArea.innerHTML = "";
  copyButton.hidden = true;
  showMessage("");
}

// ---------- The balancing logic ----------

function makeTeams(playerArray, teamCount) {
  // 1. Shuffle, then sort strongest → weakest.
  //    (Shuffling first means players with the same skill come out
  //     in a random order, so each click gives new line-ups.)
  const sorted = shuffle(playerArray).sort((a, b) => b.skill - a.skill);

  // 2. No team may have more than this many players
  const maxSize = Math.ceil(playerArray.length / teamCount);

  // 3. Make empty teams
  const teams = [];
  for (let i = 0; i < teamCount; i++) {
    teams.push({ players: [], total: 0 });
  }

  // 4. Give each player to the weakest team that isn't full yet
  sorted.forEach((player) => {
    const openTeams = teams.filter((t) => t.players.length < maxSize);

    // Find the open team with the lowest total
    // (if two are tied, pick the one with fewer players)
    let best = openTeams[0];
    openTeams.forEach((team) => {
      if (
        team.total < best.total ||
        (team.total === best.total && team.players.length < best.players.length)
      ) {
        best = team;
      }
    });

    best.players.push(player);
    best.total += player.skill;
  });

  return teams;
}

// ---------- Drawing the matchup: both teams on one field ----------
// Teams 1 and 2 face each other on one flat, top-down field.
// Any extra teams (3 and 4) wait on the bench.

// Pickup-style bib colors, one per team (in order).
// "text" is the color of the initials, so they're readable on the bib.
// "edge" is the outline color (white needs a dark one to be visible).
const BIBS = [
  { name: "Red", color: "#e5484d", text: "white", edge: "rgba(255, 255, 255, 0.9)" },
  { name: "Blue", color: "#3e63dd", text: "white", edge: "rgba(255, 255, 255, 0.9)" },
  { name: "Yellow", color: "#f5c518", text: "#1a1a1a", edge: "rgba(255, 255, 255, 0.9)" },
  { name: "White", color: "#f4f4f5", text: "#1a1a1a", edge: "#4b524e" },
];

// "Sam Lee" → "SL", "ana" → "AN"
function getInitials(name) {
  const words = name.trim().split(/\s+/);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

// How many players go in each line, from the back (defense) to the front.
// Example: 5 players → [2, 2, 1] = 2 at the back, 2 in the middle, 1 up front.
function formationRows(count) {
  const formations = {
    1: [1],
    2: [2],
    3: [2, 1],
    4: [2, 2],
    5: [2, 2, 1],
    6: [3, 2, 1],
    7: [3, 3, 1],
    8: [3, 3, 2],
  };
  if (formations[count]) {
    return formations[count];
  }
  // Bigger teams: lines of 3, with whatever is left over up front
  const rows = [];
  for (let left = count; left > 0; left -= 3) {
    rows.push(Math.min(3, left));
  }
  return rows;
}

// A team's average skill with one decimal, like "2.8"
function averageSkill(team) {
  return (team.total / team.players.length).toFixed(1);
}

// A round token in the bib color with the player's initials.
// Used on the field and (smaller) on the bench.
function makeDot(player, bib) {
  const dot = document.createElement("span");
  dot.className = "dot";
  dot.textContent = getInitials(player.name);
  dot.style.background = bib.color;
  dot.style.color = bib.text;
  dot.style.borderColor = bib.edge;
  dot.title = `${player.name} (skill ${player.skill})`;
  return dot;
}

// ---- Team names ----
// Each team gets a fun name like "Red Rockets": its bib color plus a word.
// (The words avoid famous club nicknames such as "Red Devils".)
const NAME_WORDS = [
  "Rockets", "Comets", "Sharks", "Falcons", "Storm", "Dragons",
  "Tigers", "Panthers", "Vipers", "Titans", "Meteors", "Cyclones",
  "Strikers", "Rhinos", "Jets", "Mustangs",
];

// Names the user typed in, saved in the browser, like { 0: "Chris's Crew" }.
// The number is the team's place (0 = Team 1), so a custom name sticks to
// that team every time you make teams.
const NAMES_KEY = "soccer-team-names";
let customNames = loadCustomNames();

// Which team's name is being edited right now (or null)
let editingTeam = null;

function loadCustomNames() {
  try {
    return JSON.parse(localStorage.getItem(NAMES_KEY)) || {};
  } catch (error) {
    return {}; // saved text was broken, so start fresh
  }
}

function saveCustomNames() {
  localStorage.setItem(NAMES_KEY, JSON.stringify(customNames));
}

// A random word from the list
function randomNameWord() {
  return NAME_WORDS[Math.floor(Math.random() * NAME_WORDS.length)];
}

// Give every team a name: the custom one if there is one, else a random one.
// Shuffling the words first means no two teams get the same word.
function assignTeamNames(teams) {
  const words = shuffle(NAME_WORDS);
  teams.forEach((team, i) => {
    team.name = customNames[i] || `${BIBS[i].name} ${words[i]}`;
  });
}

// The team's name: a button you can tap to rename, or a text box while editing
function makeTeamName(team, teamIndex) {
  if (editingTeam === teamIndex) {
    const input = document.createElement("input");
    input.className = "team-name-input";
    input.value = team.name;
    input.maxLength = 24;
    input.setAttribute("aria-label", "Team name");
    // Enter saves, Escape cancels, and clicking away also saves
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        finishRename(teamIndex, input.value);
      } else if (event.key === "Escape") {
        finishRename(teamIndex, null);
      }
    });
    input.addEventListener("blur", () => finishRename(teamIndex, input.value));
    return input;
  }

  const button = document.createElement("button");
  button.type = "button";
  button.className = "team-name";
  button.textContent = team.name;
  button.title = "Tap to rename";
  button.addEventListener("click", () => startRename(teamIndex));
  return button;
}

function startRename(teamIndex) {
  editingTeam = teamIndex;
  renderTeams(lastTeams, false);
  // Put the cursor in the new text box, with the old name selected
  const input = teamsArea.querySelector(".team-name-input");
  input.focus();
  input.select();
}

// newName is the typed text, or null to cancel
function finishRename(teamIndex, newName) {
  if (editingTeam !== teamIndex) {
    return; // already finished (Enter and blur can both happen)
  }
  editingTeam = null;

  if (newName !== null) {
    const clean = newName.trim();
    if (clean === "") {
      // An empty name means "go back to a random name"
      delete customNames[teamIndex];
      lastTeams[teamIndex].name = `${BIBS[teamIndex].name} ${randomNameWord()}`;
    } else {
      customNames[teamIndex] = clean;
      lastTeams[teamIndex].name = clean;
    }
    saveCustomNames();
  }

  renderTeams(lastTeams, false);
}

// ---- Tap to swap ----

// Is this the player that's currently picked?
function isSelected(teamIndex, playerIndex) {
  return (
    selectedSpot !== null &&
    selectedSpot.team === teamIndex &&
    selectedSpot.index === playerIndex
  );
}

// Make a player's element tappable, and mark it if it's picked or just swapped
function makeSwappable(element, player, bib, teamIndex, playerIndex) {
  element.type = "button";
  element.addEventListener("click", () => handlePlayerTap(teamIndex, playerIndex));
  element.setAttribute("aria-label", `${player.name}, ${bib.name} team, skill ${player.skill}`);
  element.setAttribute("aria-pressed", isSelected(teamIndex, playerIndex)); // for screen readers

  if (isSelected(teamIndex, playerIndex)) {
    element.classList.add("selected");
  }
  if (justSwapped.includes(player)) {
    element.classList.add("swapped");
  }
}

// Trade two players between teams, and fix both teams' totals
function swapPlayers(a, b) {
  const teamA = lastTeams[a.team];
  const teamB = lastTeams[b.team];
  const playerA = teamA.players[a.index];
  const playerB = teamB.players[b.index];

  // Each player takes the other's spot (so they also take their position)
  teamA.players[a.index] = playerB;
  teamB.players[b.index] = playerA;

  // Team A loses playerA's skill and gains playerB's, and the other way around
  teamA.total += playerB.skill - playerA.skill;
  teamB.total += playerA.skill - playerB.skill;

  justSwapped = [playerA, playerB];
}

// What happens when someone taps a player
function handlePlayerTap(teamIndex, playerIndex) {
  justSwapped = [];
  const tapped = { team: teamIndex, index: playerIndex };

  if (selectedSpot === null || selectedSpot.team === teamIndex) {
    // Nobody picked yet, or a player on the same team: pick this one.
    // (Tapping the picked player again un-picks them.)
    selectedSpot = isSelected(teamIndex, playerIndex) ? null : tapped;
  } else {
    // A player on another team is already picked: swap them!
    swapPlayers(selectedSpot, tapped);
    selectedSpot = null;
  }

  renderTeams(lastTeams, false); // redraw, without the pop-in animation
}

// The line of help text under the field
function makeSwapHint(teams) {
  const hint = document.createElement("p");
  hint.className = "swap-hint";

  if (selectedSpot !== null) {
    const picked = teams[selectedSpot.team].players[selectedSpot.index];
    hint.textContent = `Now tap a player on another team to swap with ${picked.name}.`;
    hint.classList.add("active");
  } else if (justSwapped.length === 2) {
    hint.textContent = `Swapped ${justSwapped[0].name} and ${justSwapped[1].name}.`;
  } else {
    hint.textContent = "Tip: tap two players on different teams to swap them.";
  }
  return hint;
}

// A player on the field: a tappable token with their name under it.
// delay = how long (in milliseconds) to wait before popping in.
function makeFieldPlayer(player, bib, delay, teamIndex, playerIndex) {
  const wrap = document.createElement("button");
  wrap.className = "player";
  // styles.css reads --delay for the pop-in animation
  wrap.style.setProperty("--delay", delay + "ms");

  const label = document.createElement("span");
  label.className = "player-name";
  label.textContent = player.name;

  wrap.append(makeDot(player, bib), label);
  makeSwappable(wrap, player, bib, teamIndex, playerIndex);
  return wrap;
}

// One team's half of the field. side is "home" (Team 1) or "away" (Team 2).
// The strongest players are first in the list, so they go in the back line.
// teamIndex is 0 for Team 1 and 1 for Team 2 (needed for swapping).
function makeHalf(team, bib, side, teamIndex) {
  const half = document.createElement("div");
  half.className = "half " + side;

  let next = 0; // which player we're up to
  formationRows(team.players.length).forEach((size) => {
    const line = document.createElement("div");
    line.className = "line";
    for (let i = 0; i < size; i++) {
      // Players pop in one after another, the two teams taking turns
      const delay = next * 90 + (side === "away" ? 45 : 0);
      line.append(makeFieldPlayer(team.players[next], bib, delay, teamIndex, next));
      next++;
    }
    half.append(line);
  });

  return half;
}

// One side of the bar above the field: color, name, total, and info
function makeScoreSide(team, bib, side, teamIndex) {
  const box = document.createElement("div");
  box.className = "score-side " + side;

  const top = document.createElement("div");
  top.className = "score-top";

  const swatch = document.createElement("span");
  swatch.className = "swatch";
  swatch.style.background = bib.color;
  swatch.style.borderColor = bib.edge;

  top.append(swatch, makeTeamName(team, teamIndex));

  const total = document.createElement("div");
  total.className = "team-total";
  total.textContent = team.total;
  total.title = "Total skill";

  const info = document.createElement("div");
  info.className = "team-info";
  info.textContent = `${team.players.length} players · avg ${averageSkill(team)}`;

  box.append(top, total, info);
  return box;
}

// The bar above the field: both teams' totals, with "vs" and the skill gap
function makeScorebar(home, away) {
  const bar = document.createElement("div");
  bar.className = "scorebar";

  const middle = document.createElement("div");
  middle.className = "vs";

  const vs = document.createElement("span");
  vs.textContent = "vs";

  // How far apart the two totals are (Math.abs turns -2 into 2)
  const gap = Math.abs(home.total - away.total);
  const gapText = document.createElement("span");
  gapText.className = "gap";
  gapText.textContent = gap === 0 ? "Even" : `Gap ${gap}`;

  middle.append(vs, gapText);

  bar.append(makeScoreSide(home, BIBS[0], "home", 0), middle, makeScoreSide(away, BIBS[1], "away", 1));
  return bar;
}

// ---- The field markings, drawn with SVG ----
// SVG shapes need a special "namespace", so we use createElementNS
// instead of createElement. svgEl() makes one and sets its attributes.
const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl(tag, attributes) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const name in attributes) {
    el.setAttribute(name, attributes[name]);
  }
  return el;
}

// All the white lines of a real pitch, measured in meters.
// A pitch is 105 m long and 68 m wide. The viewBox adds 4 m of grass
// around the edge (from -4 to 109 across, -4 to 72 down).
function makePitchLines() {
  const svg = svgEl("svg", { viewBox: "-4 -4 113 76", class: "pitch-lines", "aria-hidden": "true" });

  const shapes = [
    ["rect", { x: 0, y: 0, width: 105, height: 68 }], // outer lines
    ["line", { x1: 52.5, y1: 0, x2: 52.5, y2: 68 }], // halfway line
    ["circle", { cx: 52.5, cy: 34, r: 9.15 }], // center circle
    ["circle", { cx: 52.5, cy: 34, r: 0.5, class: "spot" }], // center spot

    // Left end (Team 1's goal)
    ["rect", { x: 0, y: 13.84, width: 16.5, height: 40.32 }], // penalty box
    ["rect", { x: 0, y: 24.84, width: 5.5, height: 18.32 }], // 6-yard box
    ["circle", { cx: 11, cy: 34, r: 0.5, class: "spot" }], // penalty spot
    ["path", { d: "M16.5 26.69 A9.15 9.15 0 0 1 16.5 41.31" }], // the "D" arc
    ["rect", { x: -2, y: 30.34, width: 2, height: 7.32, class: "goal" }], // goal

    // Right end (Team 2's goal), the mirror image
    ["rect", { x: 88.5, y: 13.84, width: 16.5, height: 40.32 }],
    ["rect", { x: 99.5, y: 24.84, width: 5.5, height: 18.32 }],
    ["circle", { cx: 94, cy: 34, r: 0.5, class: "spot" }],
    ["path", { d: "M88.5 26.69 A9.15 9.15 0 0 0 88.5 41.31" }],
    ["rect", { x: 105, y: 30.34, width: 2, height: 7.32, class: "goal" }],

    // Corner arcs (little quarter circles in each corner)
    ["path", { d: "M1 0 A1 1 0 0 1 0 1" }],
    ["path", { d: "M104 0 A1 1 0 0 0 105 1" }],
    ["path", { d: "M0 67 A1 1 0 0 1 1 68" }],
    ["path", { d: "M104 68 A1 1 0 0 1 105 67" }],
  ];

  shapes.forEach(([tag, attributes]) => {
    svg.append(svgEl(tag, attributes));
  });
  return svg;
}

// The shared field: the lines, then Team 1's half and Team 2's half
function makePitch(home, away) {
  const pitch = document.createElement("div");
  pitch.className = "pitch";

  // The players sit in a layer on top of the lines
  const playersLayer = document.createElement("div");
  playersLayer.className = "players";
  playersLayer.append(makeHalf(home, BIBS[0], "home", 0), makeHalf(away, BIBS[1], "away", 1));

  pitch.append(makePitchLines(), playersLayer);
  return pitch;
}

// Teams 3 and 4 (if any) wait here for their turn
function makeBench(teams) {
  const bench = document.createElement("div");
  bench.className = "bench";

  const heading = document.createElement("h3");
  heading.textContent = "Next up · winner stays on";
  bench.append(heading);

  // slice(2) skips Teams 1 and 2, who are already on the field
  teams.slice(2).forEach((team, i) => {
    const number = i + 3; // Team 3, Team 4
    const bib = BIBS[number - 1];

    const card = document.createElement("div");
    card.className = "bench-team";
    card.style.borderLeftColor = bib.color === "#f4f4f5" ? bib.edge : bib.color;

    const title = document.createElement("h4");

    const stats = document.createElement("span");
    stats.className = "bench-stats";
    stats.textContent = `${bib.name} bibs · total ${team.total} · avg ${averageSkill(team)}`;
    // number - 1 is this team's place in the teams list (Team 3 → 2)
    title.append(makeTeamName(team, number - 1), stats);

    const chips = document.createElement("div");
    chips.className = "chips";
    team.players.forEach((player, playerIndex) => {
      const chip = document.createElement("button");
      chip.className = "chip";
      const name = document.createElement("span");
      name.textContent = player.name;
      chip.append(makeDot(player, bib), name);
      // number - 1 is this team's place in the teams list (Team 3 → 2)
      makeSwappable(chip, player, bib, number - 1, playerIndex);
      chips.append(chip);
    });

    card.append(title, chips);
    bench.append(card);
  });

  return bench;
}

// Draw the matchup (and the bench, when there are more than 2 teams).
// animate = true makes the players pop in (only when teams are first made).
function renderTeams(teams, animate) {
  teamsArea.innerHTML = "";

  const matchup = document.createElement("div");
  matchup.className = animate ? "matchup animate" : "matchup";
  matchup.append(makeScorebar(teams[0], teams[1]), makePitch(teams[0], teams[1]), makeSwapHint(teams));
  teamsArea.append(matchup);

  if (teams.length > 2) {
    teamsArea.append(makeBench(teams));
  }
}

// ---------- Copying the teams as text ----------

// Turn the teams into plain text, ready to paste into a group chat:
//   Red Rockets (Red bibs, total 9)
//   - Sam
//   - Ana
function teamsToText(teams) {
  const blocks = teams.map((team, i) => {
    const names = team.players.map((player) => "- " + player.name);
    return `${team.name} (${BIBS[i].name} bibs, total ${team.total})\n` + names.join("\n");
  });
  return "⚽ Today's teams\n\n" + blocks.join("\n\n");
}

function copyTeams() {
  const text = teamsToText(lastTeams);

  // navigator.clipboard.writeText copies text. It takes a moment,
  // so it gives back a "promise": .then runs if it worked,
  // .catch runs if it failed.
  navigator.clipboard
    .writeText(text)
    .then(() => {
      copyButton.textContent = "Copied ✓";
      // After 2 seconds, change the button back
      setTimeout(() => {
        copyButton.textContent = "Copy teams";
      }, 2000);
    })
    .catch(() => {
      showMessage("Sorry, couldn't copy. Try selecting the teams and copying by hand.");
    });
}

// ---------- Event listeners (react to the user) ----------

// When the form is submitted (button click or Enter key)
form.addEventListener("submit", (event) => {
  event.preventDefault(); // stop the page from reloading
  addPlayer(nameInput.value, Number(skillSelect.value));
  nameInput.value = "";
  nameInput.focus(); // put the cursor back for the next name
});

// When "Make Teams" is clicked
makeTeamsButton.addEventListener("click", () => {
  const teamCount = Number(teamCountSelect.value);

  if (players.length < teamCount) {
    showMessage(`Add at least ${teamCount} players for ${teamCount} teams.`);
    teamsArea.innerHTML = "";
    copyButton.hidden = true; // no teams, so nothing to copy
    return;
  }

  showMessage("");
  lastTeams = makeTeams(players, teamCount);
  selectedSpot = null; // new teams, so forget any picked player
  justSwapped = [];
  editingTeam = null;
  assignTeamNames(lastTeams);
  renderTeams(lastTeams, true);
  copyButton.hidden = false; // teams exist now, so show the Copy button
});

// When "Copy Teams" is clicked
copyButton.addEventListener("click", copyTeams);

// When "Clear All" is clicked
clearAllButton.addEventListener("click", clearAllPlayers);

// When the page first loads, bring back any saved players and draw them
players = loadPlayers();
renderPlayers();

// ---------- Reactive background (dots that lift near the mouse) ----------
// A faint grid of tiny dots is drawn on a <canvas> behind the page.
// Dots close to the mouse rise a few pixels and glow a little brighter,
// then smoothly settle back down when the mouse moves away.

const bgCanvas = document.getElementById("bg");
const bgContext = bgCanvas.getContext("2d"); // the "pen" we draw with

const DOT_SPACING = 26; // pixels between dots
const MOUSE_REACH = 140; // how far from the mouse dots react
const MAX_LIFT = 3; // how many pixels a dot rises, at most

let dots = []; // each dot: { x, y, lift } where lift goes from 0 (flat) to 1 (fully up)
const mouse = { x: -9999, y: -9999 }; // starts far off screen
let isAnimating = false;

// People who turn on "reduce motion" on their device get still dots
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Size the canvas to the window and lay out the grid of dots
function setupBackground() {
  // Draw at the screen's real pixel density so dots look sharp
  const ratio = window.devicePixelRatio || 1;
  bgCanvas.width = window.innerWidth * ratio;
  bgCanvas.height = window.innerHeight * ratio;
  bgContext.setTransform(ratio, 0, 0, ratio, 0, 0);

  dots = [];
  for (let y = DOT_SPACING / 2; y < window.innerHeight; y += DOT_SPACING) {
    for (let x = DOT_SPACING / 2; x < window.innerWidth; x += DOT_SPACING) {
      dots.push({ x: x, y: y, lift: 0 });
    }
  }
  drawBackground();
}

// Draw every dot once. Returns true if some dots are still moving.
function drawBackground() {
  bgContext.clearRect(0, 0, window.innerWidth, window.innerHeight);
  let stillMoving = false;

  dots.forEach((dot) => {
    // How close is the mouse? 1 = right on top, 0 = out of reach
    const distance = Math.hypot(dot.x - mouse.x, dot.y - mouse.y);
    const target = distance < MOUSE_REACH ? 1 - distance / MOUSE_REACH : 0;

    // Move 15% of the way toward the target each frame, for a smooth ease
    dot.lift += (target - dot.lift) * 0.15;
    if (Math.abs(target - dot.lift) > 0.002) {
      stillMoving = true;
    }

    const lift = dot.lift * dot.lift; // squaring makes the edge of the effect softer

    // Raised dots are brighter, a bit bigger, and drawn a few pixels higher
    bgContext.fillStyle = `hsla(150, 30%, 85%, ${0.07 + lift * 0.3})`;
    bgContext.beginPath();
    bgContext.arc(dot.x, dot.y - lift * MAX_LIFT, 1 + lift * 0.9, 0, Math.PI * 2);
    bgContext.fill();
  });

  return stillMoving;
}

// Keep drawing (about 60 times a second) until every dot has settled,
// then stop, so it uses no battery while nothing is moving
function animateBackground() {
  if (drawBackground()) {
    requestAnimationFrame(animateBackground);
  } else {
    isAnimating = false;
  }
}

function startAnimating() {
  if (!isAnimating) {
    isAnimating = true;
    requestAnimationFrame(animateBackground);
  }
}

setupBackground();
window.addEventListener("resize", setupBackground);

if (!reduceMotion) {
  // Follow the mouse (or a finger dragging on a phone)
  window.addEventListener("pointermove", (event) => {
    mouse.x = event.clientX;
    mouse.y = event.clientY;
    startAnimating();
  });

  // When the mouse leaves the window, let the dots settle back down
  document.documentElement.addEventListener("pointerleave", () => {
    mouse.x = -9999;
    mouse.y = -9999;
    startAnimating();
  });
}
