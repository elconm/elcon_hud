-- Settings of elcon_hud. `restart elcon_hud` in the server console after a change.
-- Read by the server and by the players' games: keep secrets out of this file.
--
-- Players change their own HUD with /hud (kept on their PC). What is below is the server's
-- side of it: where the job, gang and money come from, the look a new player starts with,
-- what they may not change, and the words.

Config = {
	-- Where job, gang, money, hunger and thirst come from:
	--   "auto": XEL when xel_core is running, else "none"
	--   "xel":  the XEL framework
	--   "none": no framework. The HUD shows from the start; another resource can still hand
	--           it a job, gang, money or needs (see the README: call("elcon_hud", "set", ...))
	framework = "auto",

	command = "hud", -- /hud opens the menu. /hud edit, /hud toggle, /hud cinema, /hud reset

	-- Keys, or "" for none: letters, digits and f1-f12. None by default, so nothing clashes
	-- with keys your other resources use.
	keys = {
		menu = "", -- opens the menu, as /hud
		toggle = "", -- the whole HUD on and off
	},

	-- Settings a player can't change: they always have the value from `defaults` below.
	-- Names are paths in `defaults`, for example "health" (native or custom bars for
	-- everyone), "elements.job.on" (the job always shows) or "vehicle.unit".
	lock = {},

	-- The words of the job and gang lines. {job} {grade} {gang} and {count} are filled in.
	job = {
		format = "{job} - {grade}",
		gangFormat = "{gang} - {grade}",
		onDuty = "[ON DUTY]",
		offDuty = "[OFF DUTY]",
		-- Jobs that never show a duty tag, and jobs that never show their grade.
		noDuty = { "unemployed" },
		noGrade = { "unemployed" },
		-- With XEL: a number in front of the job (how many of that job are on duty now) and
		-- after the gang (how many of the gang are on). Off by default: it tells who is around.
		counts = { job = false, gang = false },
	},

	-- A postal resource the location line asks for the nearest postal, or false for none:
	-- call(resource, fn, x, y) returning { code = "3104", area = "Vice Beach" } (area is
	-- optional) or just the code. Nothing happens while that resource isn't running.
	postal = { resource = "elcon_postal", fn = "nearest" },

	-- The voice resource. With it running the voice icon shows, and lights up on the radio.
	-- Its range shows when that resource says it (the README has the few lines to add).
	voice = "voice",

	-- What the game's own HUD keeps. The cash figure goes while the HUD's money shows, and
	-- the game's stamina bar while the HUD's own stamina shows. FasterMP can't hide the
	-- game's health bar yet: in "custom" it still comes up with the game's HUD (D-pad down).
	game = { hideCash = true, hideStamina = true },

	-- Names for the weapon over the ammo count, by the game's hash (weapon.current()).
	weapons = {
		["362c337e"] = "Pistol",
		["13a8dc79"] = "Rifle",
		["517ab3f0"] = "Molotov",
		["25eae03c"] = "Sticky bomb",
		["c24e18bf"] = "Frag grenade",
		["82ace2d4"] = "Flash grenade",
	},

	-- Highest number on the speedometer's dial.
	dial = { mph = 160, kmh = 260 },

	-- With XEL: a 0-100 stress value kept by another resource in the character's metadata,
	-- under this key. No such value: the stress icon stays away whatever the player picks.
	stressKey = "stress",

	-- The look a new player starts with, and what "Reset" goes back to. Every setting the
	-- menu has is here. Colours are #rrggbb. Positions are shares of the screen from the
	-- side the element hangs on: ax "l", "c" or "r" (left, centre, right), ay "t", "c" or
	-- "b"; x and y from that side (for "c", from the left or top to the middle).
	defaults = {
		visible = true,
		follow = "always", -- "always", or "game": only while the game's own HUD is up
		scale = 1.0, -- 0.6 to 1.6
		opacity = 1.0, -- 0.3 to 1
		font = "bebas", -- bebas, oswald, barlow, rajdhani, teko, chakra
		accent = "#ff2d55",
		health = "custom", -- "custom": the icons below. "native": the game's own bars
		cinema = { on = false, size = 11, hideHud = true },

		status = {
			style = "fill", -- fill, ring, diamond, box, bar, minimal
			dir = "row", -- row or column
			size = 46, -- pixels on a 1080-line screen
			gap = 10,
			values = true, -- the share under each icon
			hideFull = false, -- hunger, thirst and stamina go while full
			hideArmorEmpty = true,
			low = 20, -- pulse below this share
			show = { health = true, armor = true, hunger = true, thirst = true, stamina = true, stress = true, voice = true },
			colors = {
				health = "#ff2d55",
				armor = "#3d8bff",
				hunger = "#ffa62b",
				thirst = "#25d0ee",
				stamina = "#8b7bff",
				stress = "#e45bd8",
				voice = "#e9e9f2",
			},
		},

		job = {
			job = true,
			grade = true,
			duty = true,
			gang = true,
			gangGrade = true,
			boss = true, -- a crown for a boss grade
			upper = true,
			align = "right", -- left, center, right
			size = 30,
			gangSize = 24,
			shadow = "strong", -- none, soft, strong
			colors = { job = "#ffffff", grade = "#ffffff", on = "#45e08a", off = "#ff5d5d", gang = "#ffffff", gangGrade = "#ffffff" },
		},

		money = { cash = true, bank = true, dirty = false, society = true, changes = true, size = 28 },
		location = { compass = true, area = true, street = true, cross = false, postal = true, id = true, clock = false },
		vehicle = { style = "analog", unit = "mph", fuel = true, passenger = true },

		-- Where each part of the HUD stands, its own size, and whether it shows at all.
		elements = {
			money = { on = true, ax = "r", ay = "t", x = 0.017, y = 0.035, s = 1 },
			job = { on = true, ax = "r", ay = "t", x = 0.017, y = 0.125, s = 1 },
			ammo = { on = true, ax = "r", ay = "t", x = 0.017, y = 0.215, s = 1 },
			status = { on = true, ax = "l", ay = "b", x = 0.195, y = 0.118, s = 1 },
			location = { on = true, ax = "l", ay = "b", x = 0.195, y = 0.024, s = 1 },
			vehicle = { on = true, ax = "r", ay = "b", x = 0.02, y = 0.045, s = 1 },
			compass = { on = false, ax = "c", ay = "t", x = 0.5, y = 0.022, s = 1 },
			info = { on = false, ax = "l", ay = "t", x = 0.012, y = 0.012, s = 1 },
		},
	},
}

Config.text = {
	usage = "/hud opens the HUD menu. /hud edit, /hud toggle, /hud cinema, /hud reset",
	help = "Your HUD: what it shows, where, and how it looks",
	shown = "HUD on.",
	hidden = "HUD off. /hud toggle brings it back.",
	cinemaOn = "Cinematic mode on. /hud cinema to leave it.",
	cinemaOff = "Cinematic mode off.",
	reset = "Your HUD is back to the server's look.",
	noPage = "The HUD needs FasterMP's browser UI (F9: nui status).",
	locked = "The server sets this one.",
}
