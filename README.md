# Lights

[![CI](https://github.com/krystofbrat/govee-lights-local-web-editor/actions/workflows/ci.yml/badge.svg)](https://github.com/krystofbrat/govee-lights-local-web-editor/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A web app and `lights` terminal command for Govee lights, with sunrise alarms, sleep timers, groups, favorites and Siri. It runs on your own computer and has **no dependencies** besides Node.js: no `npm install`, no database, no account besides your Govee one.

> Not affiliated with or endorsed by Govee. It uses Govee's public developer API and the LAN protocol their lights speak.

## Screenshots

<p align="center">
  <img src="docs/screenshots/lights.png" width="240" alt="The Lights tab on a phone: how many lights are on, the next alarm, favorites, a room, and each light with its brightness and power switch">
  <img src="docs/screenshots/color-wheel.png" width="240" alt="One light's controls: brightness, dimmer than 1%, favorites, and a color wheel to drag on">
  <img src="docs/screenshots/alarms.png" width="240" alt="The Alarms tab: a sunrise fade on weekdays and lights that come on 30 minutes before sunset on weekends, each showing how its last run went">
</p>
<p align="center">
  <img src="docs/screenshots/try-scene.gif" width="300" alt="Trying a Govee scene: the lights show it for 10 seconds, then go back unless you tap Keep">
</p>

## What it does

- **Local Wi-Fi (LAN) control**: on/off, brightness, color and white respond instantly and work without internet.
- **Govee cloud API**: Govee scenes, DIY scenes and snapshots, music mode, per-segment colors, and lights that don't have LAN Control.
- **Alarms**: sunrise fade to wake up (from 0.1% deep red → warm → bright white), turn on, turn off with a fade-out, per weekday, with its own time on some days if you like (5:30 on Monday, 6:30 the rest of the week). At a clock time, or with the real sun: “30 minutes before sunset”, “at sunrise”.
- **Alarms you can trust**: each alarm shows how its last run went (or that it was missed because the Mac was asleep), and a Mac notification warns you ahead of time if the next one may not run, like when the Mac is on battery.
- **One-tap favorites**: it starts with Bright, Relax, Focus, Movie and Night light. Tap *Edit* next to them to change any one's color, white or brightness, delete it, or add your own. Plus a drag-to-pick **color wheel**.
- **Dimmer than 1%**: 0.5%, 0.25% or 0.1% for a night light, below the lowest brightness Govee allows (see *Things to know*).
- **Try before you keep**: trying a scene or color shows it for 10 seconds, then goes back unless you keep it.
- **My scenes**: every scene you turn on is saved, so it's one tap away next time. *Edit* in the scene list deletes scenes you don't want, including Govee's own ones (only from this app; Govee keeps them, so they can be brought back).
- **Save what's on now**: keeps every light's own color and brightness as one favorite, including looks set in the Govee app (Govee's API doesn't share the scenes you make in their app, so this is how to bring them over).
- **Siri and Shortcuts**: "Hey Siri, movie mode" turns on a favorite, with the same words as the terminal command.
- **Sleep timers**, **groups/rooms**, **favorites**, and a phone-friendly UI (open it on your phone, then *Add to Home Screen*). Open pages reload by themselves after an update.

## Requirements

- **Node.js 20 or newer** (`node -v` to check). Get it from [nodejs.org](https://nodejs.org) or `brew install node`.
- **Govee Wi-Fi lights.** Bluetooth-only models can't be controlled.
- **macOS** for the full experience. The server itself runs anywhere Node does (Linux, a Raspberry Pi, Windows), but `lights service` (start at login), keeping the computer awake for alarms, and alarm notifications are macOS only. Elsewhere, run `node server.js` from systemd or your init system of choice (see [A server that stays home](#a-server-that-stays-home-raspberry-pi)).
- At least one of:
  - a **Govee API key** (free, needed for scenes and for lights without LAN Control), or
  - **LAN Control** switched on for your lights (works with no key and no internet).

## Install

```sh
git clone https://github.com/krystofbrat/govee-lights-local-web-editor.git
cd govee-lights-local-web-editor
npm link                    # puts the `lights` command on your PATH
```

Then:

1. **Get an API key**: Govee Home app → Profile → ⚙ Settings → *Apply for API Key*. It arrives by email, usually within minutes.
2. **Turn on LAN Control** (optional but faster): Govee Home app → each light → ⚙ → *LAN Control*. Not every model has it; those still work through the cloud.
3. Run:

   ```sh
   lights service install      # macOS: starts the server at login, so alarms always fire
   lights key <your-api-key>   # checks the key, then saves it
   lights open                 # opens http://localhost:8420
   ```

Not on macOS, or don't want it running at login? `npm start` (or `node server.js`) runs the server in the foreground. Any `lights` command also starts it in the background if it isn't running (unless `LIGHTS_SERVER` points to another computer, see below).

To use it from your phone, open the address the server prints at startup (like `http://192.168.1.20:8420`) on the same Wi-Fi.

### A server that stays home (Raspberry Pi)

Alarms only run while the server does, so a laptop you take with you misses them. A Raspberry Pi on the same Wi-Fi as the lights can run it all the time: a Pi 4, Pi 5 or Pi Zero 2 W is plenty. (Not a Raspberry Pi Pico: that's a microcontroller, and it can't run Node.js.)

1. With *Raspberry Pi Imager*, put **Raspberry Pi OS Lite (64-bit)** on a microSD card. In its settings, set the hostname `lights`, a user name (like `pi`), your home Wi-Fi (not a guest network), **your time zone** (alarms use the Pi's clock), and turn on SSH.
2. From your computer, `ssh pi@lights.local`, then install Node.js and the app:

   ```sh
   curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
   sudo apt-get install -y nodejs git
   git clone https://github.com/krystofbrat/govee-lights-local-web-editor.git ~/lights
   mkdir -p ~/lights/data
   ```

3. Moving from a Mac? Bring your alarms, favorites and API key along, and stop the Mac's server so the alarms don't run twice. On the Mac, in the app's folder:

   ```sh
   lights service uninstall; lights stop
   scp data/lights.json pi@lights.local:~/lights/data/
   mv data data-old
   ```

4. On the Pi, start the server now and at every boot:

   ```sh
   sudo tee /etc/systemd/system/lights.service >/dev/null <<EOF
   [Unit]
   Description=Govee lights server
   Wants=network-online.target
   After=network-online.target

   [Service]
   User=$USER
   WorkingDirectory=$HOME/lights
   ExecStart=/usr/bin/node server.js
   Restart=on-failure

   [Install]
   WantedBy=multi-user.target
   EOF
   sudo systemctl enable --now lights
   ```

   Its log: `journalctl -u lights -f`. To update: `cd ~/lights && git pull && sudo systemctl restart lights`.
5. Open `http://lights.local:8420`. To keep using `lights` commands on your Mac, tell them where the server is:

   ```sh
   echo 'export LIGHTS_SERVER=lights.local' >> ~/.zshrc   # and LIGHTS_PIN=<your PIN>, if you set one
   ```

   Open a new Terminal window, and `lights` talks to the Pi. It never starts a server on the Mac (it warns you if the Mac still has one installed). `lights stop`, `restart`, `logs` and `dev` tell you how to do them on the Pi.

The Mac-only parts (keeping the computer awake, alarm notifications, the battery warning) don't apply on a Pi. The Alarms tab still shows how each alarm went.

## Terminal

```sh
lights                         # status of every light
lights off                     # everything off
lights bedroom on              # a light or group, partial names work
lights desk 40                 # brightness
lights desk 0.25               # dimmer than 1%
lights red | lights warm       # color / white (also "#ff8800", 2700)
lights scene aurora            # Govee scene
lights fav cozy                # apply a favorite
lights sleep 30                # fade out over 30 min, then off
lights alarm add 6:45 wake weekdays --for 30   # sunrise fade, done at 6:45
lights alarm add 6:30 wake weekdays mon,wed=5:30   # 5:30 on Mon and Wed, 6:30 the other weekdays
lights alarm add 23:30 off daily --for 15 --lights bedroom
lights alarm add sunset-30 on --fav cozy       # 30 min before the sun sets
lights location 50.08 14.43    # where you are, for sunrise/sunset times
lights pin 482193              # other devices need this PIN (lights pin off)
lights lan add 192.168.0.23    # a light the Wi-Fi scan can't find (lights lan: which answer)
lights alarms                  # list, with how each last ran; lights alarm off|on|rm|test <n>
lights group add bedroom lamp strip
lights restart | logs          # server control
lights dev                     # developer page: see how it works
lights help                    # everything else
```

## Siri and Shortcuts

Anything the `lights` command can do, an Apple Shortcut can do too, so Siri can. For example, **"Hey Siri, movie mode"**:

1. In the web app, set your lights the way you like them for a movie. On the Lights tab, tap **★ Save what's on now** and name it **Movie**.
2. Find your computer's name: on the Mac, *System Settings → General → Sharing*, at the bottom (like `My-Mac.local`). The address under *Settings → On your phone* in the web app works too, but it can change when your router restarts.
3. On your iPhone, open **Shortcuts**, tap **+**, then **Add Action** and choose **Get Contents of URL**.
4. Tap **URL** and type `http://My-Mac.local:8420/api/shortcut`, with your computer's name.
5. Tap **›** next to it to show more options:
   - **Method**: `POST`
   - **Headers** (only if you set a PIN): add `X-Lights-Pin` with your PIN as the value
   - **Request Body**: `JSON`. Add two **Text** fields: `target` = `all`, and `do` = `movie`
6. Optional, so Siri tells you how it went: add **Get Dictionary Value** (key `message`), then **Speak Text**.
7. Rename the shortcut to **Movie mode** (tap its name at the top). Now say *"Hey Siri, movie mode"*.

The phone has to be on the same Wi-Fi as the computer, or connected to it with Tailscale.

**`target`** is a light or group, by name (`bedroom`; part of a name works) or `all`. **`do`** takes the same words as the terminal command:

| `do` | What happens |
| --- | --- |
| `on`, `off`, `toggle` | Power |
| `40` | Brightness 40% (`0` is off) |
| `warm`, `cool`, `2700` | White |
| `red`, `#ff8800` | Color |
| `warm 40`, `red 10` | Both at once |
| `movie`, `fav movie` | A favorite (with no favorite by that name: a Govee scene) |
| `scene aurora` | A Govee scene |
| `music` | Music mode |

The answer is JSON, with a sentence in `message` (like `Desk and Lamp: ★ Movie`) and how each light did in `results`. From a terminal on another computer:

```sh
curl -X POST http://My-Mac.local:8420/api/shortcut \
  -H 'Content-Type: application/json' -H 'X-Lights-Pin: 482193' \
  -d '{"target": "bedroom", "do": "off"}'
```

It only takes POST with a JSON body, so other websites can't trigger it. `POST /api/control` works from Shortcuts too, if you'd rather build the full action yourself (see the API tab of the developer page).

## Things to know

**Alarms run on your computer, not on the lights.** Govee doesn't let other apps write the timers stored on the light, so the server has to be running when an alarm is due. On macOS it keeps the Mac from sleeping on its own **while it's plugged in** (`caffeinate -s`). On battery or with the lid closed, a MacBook sleeps and alarms won't fire. To let the Mac sleep anyway, set `LIGHTS_ALLOW_SLEEP=1`.

**You'll know when an alarm didn't work, or may not.** Each alarm shows its last run: "reached all 3 lights", which lights didn't answer and why (like no internet), or *Missed* if the Mac was asleep or the server wasn't running. When an alarm is less than 10 hours away and the Mac is on battery, or its lights aren't answering, the alarm shows a warning, and after 5 minutes you also get a Mac notification. A failed or missed alarm sends one too. Notifications come from *Script Editor* (that's how scripts show them); if none appear, allow it in *System Settings → Notifications*. To turn them off, set `LIGHTS_NO_NOTIFY=1`. The log (`data/server.log`) has the time on every line.

**The sunrise starts below 1%.** On lights with color LEDs it begins at about 0.1% (1% with a very dark red, see *Dimmer than 1%* below) and grows from there, so the first minutes are gentler than Govee's 1%. Lights without color LEDs start at 1%.

**Anyone on your Wi-Fi can use it, unless you set a PIN.** The server listens on your local network so your phone can reach it, so without a PIN anyone on the same network can open the web app and control your lights. To keep them out, set one in *Settings → PIN* or with `lights pin <4-12 digits>`:

- Phones and other computers ask for it once, then stay unlocked for a year. Changing the PIN logs them all out.
- This computer never needs it, so the `lights` command and the developer page keep working. Requests passed on by a proxy running on this computer (like `tailscale serve`) still need it.
- Only a salted hash of the PIN is stored, never the PIN. After 5 wrong tries in a row, each try has to wait 30 seconds.
- Shortcuts and `curl` from other devices send it in a header: `Authorization: Bearer <pin>` or `X-Lights-Pin: <pin>`.
- Forgot it? Run `lights pin off` (or `lights pin <new>`) on the computer.
- The connection is plain HTTP, so someone who can watch your Wi-Fi traffic could still see the PIN. It keeps out guests and housemates, not a determined attacker on your network.

Either way, requests from other websites and DNS-rebinding tricks are blocked, and the browser only ever sees the last 4 characters of your API key. **Don't port-forward 8420 or expose it to the internet.** For access away from home, use a VPN such as Tailscale: open the computer's Tailscale name (like `http://mymac.tail1234.ts.net:8420`) or its 100.x address.

**Your data stays in `data/`.** Settings, alarms, groups, favorites, your location (rounded to about 1 km), the API key and the log live in `data/lights.json` (file mode 600) and `data/server.log`. The folder is in `.gitignore`; never commit it.

**Alarms at sunrise or sunset** follow the real sun where you are: set your location in *Settings → Location* or with `lights location <latitude> <longitude>`, then pick *Sun rises* or *Sun sets* in the alarm, up to 4 hours before or after. The times are worked out on your computer (NOAA's formula, no internet needed) and change every day. Near the poles, days without a sunrise or sunset are skipped and logged. A *sunrise fade* is different: it's the wake-up fade from red to white, and it can end at any time, including at sunrise.

**Dimmer than 1%.** Govee's lowest brightness is 1%. Below that, the app sets 1% and a darker version of the same color: 0.25% means a quarter of the color's strength. It only works on lights with color LEDs, whites are made with them too, and moving the brightness back to 1% or more brings the real color back. How much darker it really gets depends on the model; some lights may show dark colors almost as bright as normal ones.

**Cloud limits.** Govee allows 10,000 cloud requests per day per key and limits how fast each light can be changed. The app queues commands per light and prefers LAN when it can. Settings shows today's count. A sunrise on a cloud-only light changes every 20 seconds (a preview more often, so it still fades); over Local Wi-Fi it changes every 2 seconds.

**What Govee's API can't do** (so neither can this app):

- Scenes you build in the Govee app (Tap-to-Run, many DIY scenes) aren't exposed to the API. Use *Save what's on now* instead.
- Lights report their color and brightness, but not which scene is playing.
- Scene pictures come from the library the Govee phone app uses. That isn't part of the official API; if it stops working, scenes simply show without pictures.

## Configuration

Everything is set in the app or with `lights` commands. These environment variables override it:

| Variable | Default | What it does |
| --- | --- | --- |
| `LIGHTS_PORT` | `8420` | Port for the web app and API |
| `LIGHTS_DATA_DIR` | `./data` | Where settings, the API key and logs are stored |
| `GOVEE_API_KEY` | | API key to use if none is saved yet |
| `LIGHTS_ALLOW_SLEEP` | | Set to `1` to let the Mac sleep (alarms may not fire) |
| `LIGHTS_NO_NOTIFY` | | Set to `1` for no Mac notifications about alarms that failed, were missed or may not run |
| `LIGHTS_ALLOWED_HOSTS` | | Extra host names the web app may be opened at, comma-separated (like `lights.example.com,mac.lan`). Exact names only. `localhost`, `*.local`, `*.ts.net`, this computer's name and IP addresses always work |
| `LIGHTS_SERVER` | | For `lights` commands: the address of a server on another computer, like `lights.local` or `192.168.1.20:8420` (port 8420 unless you give one). `lights` then uses it and never starts a server on this computer |
| `LIGHTS_PIN` | | For `lights` commands with `LIGHTS_SERVER`: that server's PIN, if it has one |
| `NO_COLOR` | | Turns off colors in `lights` output |

On macOS, `lights service install` saves the `LIGHTS_*` variables that are set when you run it, so they still apply at login and after `lights restart`. `lights service status` shows them. To change them, set them and run `lights service install` again; to drop one, unset it first. Keep `LIGHTS_PORT` and `LIGHTS_DATA_DIR` in your shell profile too (like `~/.zshrc`), because `lights` commands need them to find the server. `GOVEE_API_KEY` and `LIGHTS_PIN` are never saved there: the service file is readable by other users on the Mac, and the key is already kept safely in `data/`.

## Troubleshooting

- **No lights found**: check the API key (`lights key <key>`), switch on LAN Control, then `lights refresh`. The computer must be on the same network as the lights for LAN.
- **"UDP port 4002 is busy"**: another Govee integration (Homebridge, Home Assistant on the same machine) is using the LAN port. Stop it, or rely on the cloud.
- **A light shows "offline"**: it's unplugged, off Wi-Fi, or Govee's cloud is down. Lights you've used before stay listed; *Forget* one in Settings once you no longer have it.
- **"Govee rate limit reached"**: wait a minute; see *Cloud limits* above.
- **Alarm didn't fire**: look under the alarm in the Alarms tab (or run `lights alarms`). *Missed* means the Mac was asleep (on battery or with the lid closed) or the server wasn't running; otherwise it says which lights didn't answer and why. `lights service status` and `lights logs` (every line has its time) tell you more.
- **No notifications**: allow *Script Editor* in *System Settings → Notifications*, then try *Send a test notification* on the developer page (Overview → Checks).
- **Lights only use the cloud, even with LAN Control on**: the Mac has to be on the same Wi-Fi as the lights (not a phone hotspot or a guest network). *Scan Wi-Fi now* on the developer page shows which lights answer. Some routers block the scan (look for *IGMP snooping* or *multicast* in its settings). The scan is also sent as a broadcast, and if that's blocked too, find the light in your router's list of devices, give it a fixed address there, and add it in *Settings → Lights → Lights the scan can't find* (or `lights lan add 192.168.0.23`): it's then asked directly. If it still doesn't answer, that model doesn't have LAN Control.
- **"Unknown host"**: the app was opened at a name it doesn't know, like a custom DNS name or a reverse proxy. To keep other websites out, it only answers to `localhost`, `*.local`, Tailscale `*.ts.net` names, this computer's name and IP addresses. Add other names to `LIGHTS_ALLOWED_HOSTS`.
- **Changed the code?** `lights restart`.

## Developer page

Open `http://localhost:8420/dev` (or run `lights dev`, or *Settings → Developer page*) to watch the server work while it runs:

- **Overview**: how a command travels from the app to a light, live status of Local Wi-Fi and the cloud, and the timings it uses.
  - **Health**: over the last hour (and day), how many cloud requests failed and how long they took, how many Wi-Fi scans any light answered, and whether the Mac is on battery or kept awake for alarms.
  - **Checks**: buttons to scan the Wi-Fi now, check that Govee's cloud answers (uses 1 request), and send a test notification.
- **Lights**: what the server knows about each light, why it uses Local Wi-Fi or the cloud for it, its cloud queue, and the raw JSON.
- **Traffic**: every message to and from the lights, LAN and cloud, with the exact payload and Govee's answer.
- **Events**: what the server pushes to open pages, and what changed each time.
- **Console**: the server's recent output.
- **API**: every route, with a working example. Send it from the page or copy it as `curl`.

It only looks, except for the API tab, whose requests are real and change your lights. The checks don't change them. It only works on the computer running the server (other devices on your Wi-Fi get a "not here" message), and it never shows the API key.

## How it's built

```text
server.js           HTTP API and live updates (server-sent events); starts everything else
bin/lights.js       the `lights` CLI; talks to the server over HTTP
lib/lan.js          Govee LAN protocol (UDP scan on 4001 by multicast, broadcast and saved addresses, replies on 4002, commands on 4003)
lib/cloud.js        Govee Developer API v2 client
lib/devices.js      merges LAN and cloud lights and sends each command over the fastest route
lib/fades.js        sunrise and fade-out engine
lib/scheduler.js    alarms (how their last run went, and why the next may not work) and sleep timers
lib/mac.js          whether the Mac is on battery, and Mac notifications
lib/health.js       how the cloud and Wi-Fi scans have been doing, for the developer page
lib/trial.js        "try" a look for a few seconds, then undo or keep
lib/library.js      scene pictures and categories (optional)
lib/store.js        reads and writes data/lights.json
lib/hosts.js        which host names the server answers to (blocks DNS rebinding), requests from this computer, and LIGHTS_SERVER
lib/auth.js         the optional PIN: hashing, login cookies and slowing down guessing
lib/service.js      the macOS start-at-login service file, with saved LIGHTS_* settings
lib/commands.js     what words like "off", "40", "warm" or "fav cozy" mean, for the CLI and Siri/Shortcuts
lib/util.js         colors, times, sunrise/sunset and parsing, shared with the web app
public/             the web app and the developer page at /dev (plain HTML, CSS and JavaScript, no build step)
test/               tests for colors, times, sun times, light names, fades and sunrises, alarms and their warnings, connection health, host names, the PIN, command words and the service file (npm test)
```

No frameworks and no build step: edit a file, run `lights restart`, and open pages reload themselves.

## Contributing

Bug reports, ideas and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for how to work on the code and run the tests. To report a security problem, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
