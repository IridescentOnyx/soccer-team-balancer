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

// ---------- Helper functions ----------

// Turn a number like 3 into "★★★☆☆"
function stars(skill) {
  return "★".repeat(skill) + "☆".repeat(5 - skill);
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

    const nameSpan = document.createElement("span");
    nameSpan.className = "name";
    nameSpan.textContent = player.name; // textContent = safe, shows as plain text

    const starSpan = document.createElement("span");
    starSpan.className = "stars";
    starSpan.textContent = stars(player.skill);

    const removeButton = document.createElement("button");
    removeButton.className = "remove";
    removeButton.textContent = "✕";
    removeButton.title = "Remove " + player.name;
    removeButton.addEventListener("click", () => removePlayer(index));

    li.append(nameSpan, starSpan, removeButton);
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
// Teams 1 and 2 face each other on one shared field, like a TV lineup
// screen before kickoff. Any extra teams (3 and 4) wait on the bench.

// Pickup-style bib colors, one per team (in order).
// "text" is the color of the initials, so they're readable on the bib.
// "edge" (only for White) is used for card edges, since white on white is invisible.
const BIBS = [
  { name: "Red", color: "#e53935", text: "white" },
  { name: "Blue", color: "#1e63d6", text: "white" },
  { name: "Yellow", color: "#fdd835", text: "#222" },
  { name: "White", color: "#fafafa", text: "#222", edge: "#c3cbc6" },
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

// A round jersey dot showing the player's initials in the bib color
function makeDot(player, bib) {
  const dot = document.createElement("div");
  dot.className = "dot";
  dot.textContent = getInitials(player.name);
  dot.style.background = bib.color;
  dot.style.color = bib.text;
  dot.title = `${player.name} (skill ${player.skill})`;
  return dot;
}

// A player on the field: jersey dot with their name under it
function makeFieldPlayer(player, bib) {
  const wrap = document.createElement("div");
  wrap.className = "player";

  const label = document.createElement("div");
  label.className = "player-name";
  label.textContent = player.name;

  wrap.append(makeDot(player, bib), label);
  return wrap;
}

// One team's half of the field. side is "home" (Team 1) or "away" (Team 2).
// The strongest players are first in the list, so they go in the back line.
function makeHalf(team, bib, side) {
  const half = document.createElement("div");
  half.className = "half " + side;

  let next = 0; // which player we're up to
  formationRows(team.players.length).forEach((size) => {
    const line = document.createElement("div");
    line.className = "line";
    for (let i = 0; i < size; i++) {
      line.append(makeFieldPlayer(team.players[next], bib));
      next++;
    }
    half.append(line);
  });

  return half;
}

// One side of the bar above the field: color, name, total, and info
function makeScoreSide(team, bib, side) {
  const box = document.createElement("div");
  box.className = "score-side " + side;

  const top = document.createElement("div");
  top.className = "score-top";

  const swatch = document.createElement("span");
  swatch.className = "swatch";
  swatch.style.background = bib.color;

  const name = document.createElement("span");
  name.className = "team-name";
  name.textContent = bib.name.toUpperCase();

  const total = document.createElement("span");
  total.className = "team-total";
  total.textContent = team.total;
  total.title = "Total skill";

  top.append(swatch, name, total);

  const info = document.createElement("div");
  info.className = "team-info";
  info.textContent = `${team.players.length} players · avg ${averageSkill(team)}`;

  box.append(top, info);
  return box;
}

// The bar above the field: "RED 14  VS  15 BLUE"
function makeScorebar(home, away) {
  const bar = document.createElement("div");
  bar.className = "scorebar";

  const vs = document.createElement("div");
  vs.className = "vs";
  vs.textContent = "VS";

  bar.append(makeScoreSide(home, BIBS[0], "home"), vs, makeScoreSide(away, BIBS[1], "away"));
  return bar;
}

// The shared field: chalk lines, then Team 1's half and Team 2's half
function makePitch(home, away) {
  const pitch = document.createElement("div");
  pitch.className = "pitch";

  // Chalk markings are empty divs; styles.css draws them with borders
  ["halfway", "center-circle", "center-spot", "box home", "box away"].forEach((name) => {
    const mark = document.createElement("div");
    mark.className = name;
    pitch.append(mark);
  });

  pitch.append(makeHalf(home, BIBS[0], "home"), makeHalf(away, BIBS[1], "away"));
  return pitch;
}

// Teams 3 and 4 (if any) wait here for their turn
function makeBench(teams) {
  const bench = document.createElement("div");
  bench.className = "bench";

  const heading = document.createElement("h3");
  heading.textContent = "⏳ Next up (winner stays on)";
  bench.append(heading);

  // slice(2) skips Teams 1 and 2, who are already on the field
  teams.slice(2).forEach((team, i) => {
    const number = i + 3; // Team 3, Team 4
    const bib = BIBS[number - 1];

    const card = document.createElement("div");
    card.className = "bench-team";
    card.style.borderLeftColor = bib.edge || bib.color; // "||" means: use edge if there is one, otherwise color

    const title = document.createElement("h4");
    title.textContent = `Team ${number} · ${bib.name}`;

    const stats = document.createElement("span");
    stats.className = "bench-stats";
    stats.textContent = ` Total ${team.total} · avg ${averageSkill(team)}`;
    title.append(stats);

    const chips = document.createElement("div");
    chips.className = "chips";
    team.players.forEach((player) => {
      const chip = document.createElement("span");
      chip.className = "chip";
      const name = document.createElement("span");
      name.textContent = player.name;
      chip.append(makeDot(player, bib), name);
      chips.append(chip);
    });

    card.append(title, chips);
    bench.append(card);
  });

  return bench;
}

// Draw the matchup (and the bench, when there are more than 2 teams)
function renderTeams(teams) {
  teamsArea.innerHTML = "";

  const matchup = document.createElement("div");
  matchup.className = "matchup";
  matchup.append(makeScorebar(teams[0], teams[1]), makePitch(teams[0], teams[1]));
  teamsArea.append(matchup);

  if (teams.length > 2) {
    teamsArea.append(makeBench(teams));
  }
}

// ---------- Copying the teams as text ----------

// Turn the teams into plain text, ready to paste into a group chat:
//   Team 1, Red bibs (total 9)
//   - Sam
//   - Ana
function teamsToText(teams) {
  const blocks = teams.map((team, i) => {
    const names = team.players.map((player) => "- " + player.name);
    return `Team ${i + 1}, ${BIBS[i].name} bibs (total ${team.total})\n` + names.join("\n");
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
      copyButton.textContent = "✓ Copied!";
      // After 2 seconds, change the button back
      setTimeout(() => {
        copyButton.textContent = "📋 Copy Teams";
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
  renderTeams(lastTeams);
  copyButton.hidden = false; // teams exist now, so show the Copy button
});

// When "Copy Teams" is clicked
copyButton.addEventListener("click", copyTeams);

// When "Clear All" is clicked
clearAllButton.addEventListener("click", clearAllPlayers);

// When the page first loads, bring back any saved players and draw them
players = loadPlayers();
renderPlayers();
