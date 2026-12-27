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

// Draw one card per team
function renderTeams(teams) {
  teamsArea.innerHTML = "";

  teams.forEach((team, i) => {
    const card = document.createElement("div");
    card.className = "team";

    const heading = document.createElement("h3");
    heading.textContent = "Team " + (i + 1);

    const list = document.createElement("ul");
    team.players.forEach((player) => {
      const li = document.createElement("li");
      li.textContent = `${player.name} (${player.skill})`;
      list.append(li);
    });

    const footer = document.createElement("p");
    footer.className = "team-stats";
    const average = (team.total / team.players.length).toFixed(1);
    footer.textContent = `Total: ${team.total} · Avg: ${average}`;

    card.append(heading, list, footer);
    teamsArea.append(card);
  });
}

// ---------- Copying the teams as text ----------

// Turn the teams into plain text, ready to paste into a group chat:
//   Team 1 (total 9)
//   - Sam
//   - Ana
function teamsToText(teams) {
  const blocks = teams.map((team, i) => {
    const names = team.players.map((player) => "- " + player.name);
    return `Team ${i + 1} (total ${team.total})\n` + names.join("\n");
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
