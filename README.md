# 🎂 Birthday Quiz

A Kahoot-style quiz for a home birthday party. The questions are shown on a wall through a projector,
and guests answer from their own phones: they scan a QR code, build an avatar and play together in real time.

- 3 rounds of 10 questions, 4 options each, exactly one correct:
  1. **Movies**
  2. **Guess the melody** (songs play from the host laptop through a speaker)
  3. **Facts about the birthday girl**
- 10 seconds per question. If everyone has answered, the question closes right away.
- Scoring: a correct answer gives 1000 points (instant) down to 500 (last second); a wrong answer gives 0.
- A leaderboard after every question and a podium at the end.
- Works without internet: only home Wi-Fi is needed.
- The quiz interface and questions are in Russian.

**Stack:** Node.js 20+, Express 5, Socket.IO, QR codes generated on the server, plain HTML/CSS/JS
with no build step. Unit tests use the built-in `node --test`; the end-to-end test uses Playwright.

## Installation

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
git clone https://github.com/3dendroid/quiz.git
cd quiz
npm install
```

### Installing on a virtual machine (Ubuntu / Debian)

**1. Set the VM network to bridged mode.** Otherwise guests' phones can't reach the VM: it gets an
internal address such as `10.0.2.15` that is not visible from the home Wi-Fi.

- VirtualBox: VM Settings → Network → Adapter 1 → Attached to: **Bridged Adapter**,
  Name: the computer's Wi-Fi adapter.
- VMware: Network Adapter → **Bridged**.
- Hyper-V: connect the VM to an **External** virtual switch.

After rebooting the VM, check its address. It must be on the same network as the router,
for example `192.168.1.x`:

```bash
hostname -I
```

**2. System packages: git and curl.**

```bash
sudo apt-get update && sudo apt-get install -y git curl
```

**3. Node.js 22.** The version in the default Ubuntu repositories can be too old,
so install it from NodeSource:

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
```

```bash
sudo apt-get install -y nodejs
```

Check the version (20 or newer is required):

```bash
node -v
```

**4. The quiz.**

```bash
git clone https://github.com/3dendroid/quiz.git && cd quiz && npm install
```

**5. Open port 3000** (only if the `ufw` firewall is enabled):

```bash
sudo ufw allow 3000/tcp
```

**6. Start.** Copy this command as is: it goes to the quiz folder and puts the VM's own address
(the first one from `hostname -I`) into the QR code. Run it from any folder:

```bash
cd ~/quiz && PUBLIC_URL=http://$(hostname -I | cut -d' ' -f1):3000 npm start
```

If `hostname -I` prints several addresses (for example, a `docker0` one first), pick the home
network one by hand: `PUBLIC_URL=http://192.168.218.68:3000 npm start`, with your own address.

> [!IMPORTANT]
> The address under the QR code on the host screen must match the output of `hostname -I`.
> Test it from a phone by typing the address into the browser. If it doesn't open, check that
> the phone's IP starts the same way (for example `192.168.218.`). If it doesn't, the VM is on
> the wrong network: in the bridged adapter settings, pick the computer's Wi-Fi adapter.

**7. Host screen.** Open `http://<VM address>:3000/host` in a browser on the computer that the
projector and speaker are connected to (this can be the VM's host computer itself).
Music plays wherever the host screen is open. Close any `/host` tab inside the VM,
otherwise the music plays in both places.

Before the party, turn off sleep mode on the computer, or the VM will go to sleep with it.

## Running

```bash
npm start
```

The console prints two addresses:

```
Экран ведущего (откройте на ноутбуке): http://localhost:3000/host
Адрес для гостей (в QR-коде):          http://192.168.1.23:3000
```

The first is the host screen, the second is the guest address encoded in the QR code.
Open the host screen in a browser and put it on the projector (F11 for full screen).

Controls: the «Далее» (Next) button in the bottom-right corner, or the **space bar**.
The «Начать игру» (Start game) button also allows the browser to play sound.

## Preparing the questions

All questions are in [`questions.json`](questions.json):

```json
{ "text": "Кто снял фильм «Титаник» (1997)?", "options": ["Стивен Спилберг", "Джеймс Кэмерон", "Кристофер Нолан", "Ридли Скотт"], "correct": 1 }
```

- `options`: exactly 4 options.
- `correct`: the index of the correct option, **starting from zero** (0 is the first, 3 is the last).
- `audio`: the name of an mp3 file in `public/audio/` (for the melody round).
- `time`: optional, a custom time for the question in seconds (default 10).

What's in each round:

1. **Movies.** Already filled in; feel free to change it.
2. **Guess the melody.** The questions and options are already filled in. The quiz
   plays the fragments itself: put 10-second mp3 files into `public/audio/` under these names.
   `final.mp3`, if present, plays on the final screen. The files are not committed (`.gitignore`):
   the repository is public and the music belongs to other people.

   | File | Song | Which fragment to use |
   |---|---|---|
   | `song01.mp3` | Michael Jackson — «Billie Jean» | the bass intro at the very start |
   | `song02.mp3` | ABBA — «Dancing Queen» | the first chorus, "You can dance…" |
   | `song03.mp3` | Кино (Kino) — «Группа крови» ("Blood Type") | the guitar intro |
   | `song04.mp3` | Nena — «99 Luftballons» | the first verse |
   | `song05.mp3` | Coldplay — «Viva la Vida» | the string intro |
   | `song06.mp3` | BTS — «Dynamite» | the first chorus |
   | `song07.mp3` | Queen — «Bohemian Rhapsody» | "Mama, just killed a man…" |
   | `song08.mp3` | Руки Вверх! (Ruki Vverkh!) — «Крошка моя» ("My Baby") | the chorus |
   | `song09.mp3` | Ed Sheeran — «Shape of You» | the marimba intro |
   | `song10.mp3` | PSY — «Gangnam Style» | "Oppan Gangnam style" |

   The order is mixed on purpose: international hits, Russian, German and K-pop.
   If a fragment that sings the song title feels too easy, use an instrumental part instead.

   Without the files the round still works: start the songs by hand from a playlist on a phone.

   To cut the fragments (install ffmpeg on the VM once: `sudo apt-get install -y ffmpeg`).
   Put the full songs into one folder and run the script. It finds each song by its title in the
   file name, cuts 15 seconds and saves it under the right number:

   ```bash
   cd ~/quiz && ./cut-songs.sh ~/Downloads
   ```

   The start times are approximate. Listen to the results, change the times in the table at the top
   of `cut-songs.sh` if needed, and run it again.
3. **Facts about the birthday girl.** 10 questions about Sasha, ordered from childhood to travels,
   Germany, favourite things and values.

Check the file after editing:

```bash
npm test
```

The test checks that every round has 10 questions, each with 4 options and a correct index from 0 to 3,
and that the melody round has real options and one file per question.

## Wi-Fi code in the lobby (optional)

Guests must be on the home Wi-Fi. To show a second QR code that connects them, with the network
name and password, create `wifi.json` in the quiz folder and restart the quiz:

```json
{ "ssid": "Network name", "password": "password" }
```

The file is not committed (`.gitignore`): the repository is public.

## Party-day checklist

- [ ] The laptop is on the **home Wi-Fi** (not mobile data) and plugged in.
- [ ] Sleep mode is off.
- [ ] The projector is connected; the screen is mirrored, or the browser window is moved to the projector.
- [ ] The speaker is connected and the volume is checked.
- [ ] `song01.mp3` … `song10.mp3` and `final.mp3` are in `public/audio/`.
- [ ] `npm start` is running, `/host` is open, full screen (F11).
- [ ] Tell the guests: "Scan the first code to join the Wi-Fi, then the second one to join the quiz."
- [ ] Guests with an iPhone: if the browser (Brave, Chrome…) asks for "local network" access,
      tap "Allow". Otherwise they get the error `ERR_LOCAL_NETWORK_PERMISSION_MISSING`.
      If they already declined: iPhone Settings → <browser> → Local Network. Safari doesn't ask.
- [ ] When everyone is in the lobby, press «Начать игру» (Start game).

If a guest closes the tab or reloads the page by accident, they just open the link again:
their score and avatar are kept.

If the address is wrong (for example, the computer is on several networks), set it manually:

```bash
PUBLIC_URL=http://YOUR_IP:3000 npm start
```

where `YOUR_IP` is the computer's address on the home network.

## Project structure

```
server/
  index.js       server: pages, QR code, Socket.IO, timer
  game.js        game rules: phases, answers, scoring
  network.js     detects the computer's address for the QR code
public/
  host.html/js   host screen (projector)
  index.html     guest's phone
  player.js      phone logic: name, avatar, answers
  avatar.js      builds the avatar from SVG parts
  style.css      styles for both screens
  audio/         mp3 files for the melody round and the final screen (not in git)
questions.json   all questions
wifi.json        Wi-Fi name and password for the lobby (optional, not in git)
cut-songs.sh     cuts the melody round fragments from full songs
tests/           tests
```

## Tests

```bash
npm test            # game logic and questions.json checks
npm run test:e2e    # browser end-to-end test (needs Playwright: npm i -D playwright && npx playwright install chromium)
```
