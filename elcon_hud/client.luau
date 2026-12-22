-- elcon_hud, the player's game: what the HUD shows, read from the game, the framework (XEL,
-- or whatever another resource hands over) and the other resources several times a second,
-- and the /hud menu. Each reading goes to the page only when it changed. Health and the car
-- come from elcon_hud_game (a FiveM-style helper: FasterMP gives those readings only to
-- FiveM-style resources); without it, health comes from the server and speed from how far
-- the player moved.

local PREFIX = "elcon_hud:"
local HELPER = "elcon_hud_game"
local UNARMED = "5595784f"
local has_page = type(SendNUIMessage) == "function"

local works = false -- the page has said it is there
local loaded = false -- a character is being played
local open = false -- the menu (or the editor) is up
local opened_at = 0
local settings -- the player's own, in the shape of Config.defaults
local data = {} -- what the page has been told
local sent = {} -- the same, as JSON, for tables
local pending = {} -- what changed since the last message
local dirty = false
local hidden_by = {} -- other resources that asked for the HUD to go (provide "hide")
local mode = nil -- where job, gang and money come from: "xel" or "none" (nil: not known yet)
local bridge = {} -- what another resource handed over (provide "set"): it wins
local bridge_loaded = nil -- "none" only: false keeps the HUD away until a resource says true
local focus -- the menu's focus on the page: below

---------------------------------------------------------------------------
-- Small helpers
---------------------------------------------------------------------------

local function has(t, name)
	return type(t) == "table" and type(t[name]) == "function"
end

local function try(fn, ...)
	if type(fn) ~= "function" then
		return nil
	end
	local ok, a, b, c = pcall(fn, ...)
	if ok then
		return a, b, c
	end
	return nil
end

local function share(n, most)
	if type(n) ~= "number" or type(most) ~= "number" or most <= 0 or n ~= n then
		return nil
	end
	return math.floor(math.max(0, math.min(1, n / most)) * 100 + 0.5)
end

local function whole(n)
	n = tonumber(n)
	if not n or n ~= n then
		return nil
	end
	return math.floor(n + 0.5)
end

local function listed(list, name)
	if type(list) ~= "table" then
		return false
	end
	for _, v in ipairs(list) do
		if v == name then
			return true
		end
	end
	return false
end

local function copy(v)
	if type(v) ~= "table" then
		return v
	end
	local out = {}
	for k, x in pairs(v) do
		out[k] = copy(x)
	end
	return out
end

local function path_get(t, path)
	for key in string.gmatch(path, "[^%.]+") do
		if type(t) ~= "table" then
			return nil
		end
		t = t[key]
	end
	return t
end

local function path_set(t, path, value)
	local keys = {}
	for key in string.gmatch(path, "[^%.]+") do
		table.insert(keys, key)
	end
	for i = 1, #keys - 1 do
		if type(t[keys[i]]) ~= "table" then
			return
		end
		t = t[keys[i]]
	end
	t[keys[#keys]] = value
end

local function busy()
	return has(input, "overlay_busy") and try(input.overlay_busy) == true
end

-- `call` answers "<name> is not running" for a resource that isn't; anything else means it is.
local function running(name)
	if type(name) ~= "string" or name == "" then
		return false
	end
	local ok, value, why = pcall(call, name, "elcon_hud_probe")
	if not ok then
		return false
	end
	if value ~= nil then
		return true
	end
	return not (type(why) == "string" and string.find(why, "is not running", 1, true) ~= nil)
end

local function text_of(v, most)
	if v == nil or v == false then
		return nil
	end
	local t = tostring(v)
	return #t > most and string.sub(t, 1, most) or t
end

---------------------------------------------------------------------------
-- The player's settings: kept in their game (store), checked against the defaults
---------------------------------------------------------------------------

-- A missing or wrong value is the default's; only what the defaults have is kept. The page
-- checks the choices and ranges again when it shows them.
local function clean(def, value)
	if type(def) == "table" then
		local out = {}
		local src = type(value) == "table" and value or {}
		for k, d in pairs(def) do
			out[k] = clean(d, src[k])
		end
		return out
	end
	if type(value) ~= type(def) then
		return def
	end
	if type(value) == "number" and (value ~= value or value == math.huge or value == -math.huge) then
		return def
	end
	if type(value) == "string" and #value > 32 then
		return def
	end
	return value
end

local function lock(s)
	if type(Config.lock) ~= "table" then
		return s
	end
	for _, path in ipairs(Config.lock) do
		if type(path) == "string" then
			local d = path_get(Config.defaults, path)
			if d ~= nil then
				path_set(s, path, copy(d))
			end
		end
	end
	return s
end

local canStore = has(store, "get") and has(store, "set")
local function load_settings()
	local saved = canStore and try(store.get, "settings") or nil
	settings = lock(clean(Config.defaults, saved))
end

local function keep()
	if canStore then
		local ok, why = pcall(store.set, "settings", settings)
		if not ok then
			print("couldn't keep the HUD settings: " .. tostring(why))
		end
	end
end

load_settings()

---------------------------------------------------------------------------
-- The page
---------------------------------------------------------------------------

local function send(message)
	if has_page and works then
		SendNUIMessage(message)
	end
end

-- One reading. Nil can't go in a table without leaving a hole, so "none" is false.
local function put(key, value)
	if value == nil then
		value = false
	end
	if type(value) == "table" then
		local text = json.encode(value)
		if sent[key] == text then
			return
		end
		sent[key] = text
	elseif data[key] == value then
		return
	end
	data[key] = value
	pending[key] = value
	dirty = true
end

local function flush()
	if not dirty or not works then
		return
	end
	dirty = false
	local d = pending
	pending = {}
	send({ action = "data", d = d })
end

local function currency()
	local shared = type(XEL) == "table" and XEL.shared or nil
	local cfg = type(shared) == "table" and shared.config or nil
	return type(cfg) == "table" and type(cfg.currency) == "string" and cfg.currency or "$"
end

local function everything()
	send({
		action = "init",
		config = { job = Config.job, text = Config.text, lock = Config.lock, dial = Config.dial },
		defaults = Config.defaults,
		settings = settings,
		currency = currency(),
	})
	pending, dirty = {}, false
	send({ action = "data", d = data })
	if open then
		send({ action = "menu", open = true })
	end
end

-- What the game's own HUD keeps while ours shows the same.
local canHide = has(hud, "hide")
local function game_parts()
	if not canHide or not settings then
		return
	end
	local on = loaded and settings.visible and next(hidden_by) == nil
	-- Only while this HUD has a cash figure of its own to show instead.
	local money = on and settings.elements.money.on and settings.money.cash and type(data.cash) == "number"
	try(hud.hide, "cash", Config.game.hideCash == true and money == true)
	local stamina = on and settings.elements.status.on and settings.status.show.stamina
	try(hud.hide, "stamina", Config.game.hideStamina == true and stamina == true)
end

---------------------------------------------------------------------------
-- Job, gang, money and needs: from XEL, or handed over by another resource
---------------------------------------------------------------------------

local xel_soc = false -- the company account, for a boss (XEL sends it on its own)

local function from_xel(p)
	local out = {}
	local job = type(p.job) == "table" and p.job or {}
	local grade = type(job.grade) == "table" and job.grade or {}
	out.job = {
		n = job.name,
		l = job.label or job.name,
		gl = grade.label,
		b = grade.isBoss == true,
		d = job.onDuty == true,
		nd = listed(Config.job.noDuty, job.name),
		ng = listed(Config.job.noGrade, job.name) or grade.label == job.label,
	}
	local gang = type(p.gang) == "table" and p.gang or nil
	if gang and gang.name and gang.name ~= "none" then
		local gg = type(gang.grade) == "table" and gang.grade or {}
		out.gang = { n = gang.name, l = gang.label or gang.name, gl = gg.label, b = gg.isBoss == true }
	else
		out.gang = false
	end
	local money = type(p.money) == "table" and p.money or {}
	out.cash, out.bank, out.dirty = tonumber(money.cash), tonumber(money.bank), tonumber(money.dirty)
	local meta = type(p.metadata) == "table" and p.metadata or {}
	out.hunger = whole(meta.hunger) or 100
	out.thirst = whole(meta.thirst) or 100
	out.stress = whole(meta[Config.stressKey])
	out.dead = meta.isDead == true
	return out
end

-- What the page shows: the framework's, with whatever another resource handed over on top.
local function compose()
	local p = mode == "xel" and type(XEL.player) == "table" and XEL.player or nil
	local f = p and from_xel(p) or {}
	local function pick(key, fallback)
		if bridge[key] ~= nil then
			return bridge[key]
		end
		return fallback
	end
	put("job", pick("job", f.job or false))
	put("gang", pick("gang", f.gang or false))
	local m = type(bridge.money) == "table" and bridge.money or {}
	put("cash", m.cash ~= nil and m.cash or f.cash)
	put("bank", m.bank ~= nil and m.bank or f.bank)
	put("dirty", m.dirty ~= nil and m.dirty or f.dirty)
	put("soc", m.society ~= nil and m.society or (p and xel_soc) or false)
	put("hu", pick("hunger", f.hunger or false))
	put("th", pick("thirst", f.thirst or false))
	put("sr", pick("stress", f.stress or false))
	put("xd", f.dead == true)
	game_parts()
end

local function set_loaded(on)
	loaded = on
	put("loaded", on)
	game_parts()
	flush()
end

local function set_mode(m)
	if Config.framework == "xel" or Config.framework == "none" then
		m = Config.framework
	end
	if (m ~= "xel" and m ~= "none") or m == mode then
		return
	end
	mode = m
	compose()
	if mode == "none" then
		set_loaded(bridge_loaded ~= false)
	else
		set_loaded(type(XEL.player) == "table" and XEL.isReady == true)
	end
end

-- The server says which: it knows what runs before anyone joins.
net.on(PREFIX .. "mode", function(m)
	set_mode(m)
end)

XEL.on("playerLoaded", function()
	if Config.framework == "none" then
		return
	end
	mode = "xel" -- XEL is there, whatever a check said
	compose()
	set_loaded(true)
	net.emit(PREFIX .. "hello")
end)
XEL.on("playerUpdated", function()
	if mode == "xel" then
		compose()
		flush()
	end
end)
XEL.on("playerUnloaded", function()
	if mode ~= "xel" then
		return
	end
	xel_soc = false
	compose()
	set_loaded(false)
	if open then
		open = false
		send({ action = "menu", open = false })
		focus()
	end
end)

-- Only a boss of a company with its own account gets this, from XEL's core.
net.on("xel:client:society", function(balance)
	xel_soc = type(balance) == "number" and balance or false
	compose()
	flush()
end)

-- Another resource hands over what it keeps. nil gives the framework's back.
--   job:   { name, label, grade, onDuty, boss } (grade and onDuty may be left out) or false
--   gang:  { name, label, grade, boss } or false
--   money: { cash, bank, dirty, society }, any of them
--   hunger, thirst, stress: 0 to 100, or false
--   loaded: false keeps the HUD away (no framework) until true
local function set_from(key, value)
	if key == "job" or key == "gang" then
		if type(value) == "table" then
			local label = text_of(value.label or value.name, 64) or ""
			local grade = text_of(value.grade, 64)
			local t = { n = text_of(value.name, 64) or label, l = label, gl = grade, b = value.boss == true }
			if key == "job" then
				t.d = value.onDuty == true
				t.nd = value.onDuty == nil or listed(Config.job.noDuty, t.n)
				t.ng = grade == nil or grade == "" or listed(Config.job.noGrade, t.n)
			end
			bridge[key] = t
		elseif value == false then
			bridge[key] = false
		else
			bridge[key] = nil
		end
	elseif key == "money" then
		if type(value) == "table" then
			bridge.money = { cash = tonumber(value.cash), bank = tonumber(value.bank), dirty = tonumber(value.dirty), society = tonumber(value.society) }
		else
			bridge.money = nil
		end
	elseif key == "hunger" or key == "thirst" or key == "stress" then
		local n = tonumber(value)
		if value == false then
			bridge[key] = false
		elseif n then
			bridge[key] = math.floor(math.max(0, math.min(100, n)) + 0.5)
		else
			bridge[key] = nil
		end
	elseif key == "loaded" then
		if value == true or value == false then
			bridge_loaded = value
		else
			bridge_loaded = nil
		end
		if mode == "none" then
			set_loaded(bridge_loaded ~= false)
		end
		return true
	else
		return false, "elcon_hud doesn't know " .. tostring(key)
	end
	compose()
	flush()
	return true
end

---------------------------------------------------------------------------
-- The game: health, armour, stamina, the car, the voice
---------------------------------------------------------------------------

-- The helper's answer, or nil. Not asked again for 5 s after it didn't answer.
local helper_down_at = nil
local relayed = false
local relay_hp = nil
local function game()
	if helper_down_at and now() - helper_down_at < 5 then
		return nil
	end
	local ok, res = pcall(call, HELPER, "read")
	if ok and type(res) == "table" then
		if helper_down_at or relayed then
			helper_down_at = nil
			if relayed then
				relayed = false
				net.emit(PREFIX .. "relay", false)
			end
		end
		return res
	end
	helper_down_at = now()
	if not relayed and loaded then
		relayed = true
		net.emit(PREFIX .. "relay", true)
	end
	return nil
end

net.on(PREFIX .. "hp", function(v)
	relay_hp = tonumber(v)
end)

local function my_pos()
	local self = me()
	local r = self and player(self.id)
	return r and r.pos or nil, r
end

-- Speed from how far the player moved, when the helper can't say.
local last_pos, last_at, moved_speed = nil, 0, 0
local function speed_from_moving()
	local p = my_pos()
	local t = now()
	if p and last_pos and t > last_at then
		local dx, dy, dz = p.x - last_pos.x, p.y - last_pos.y, p.z - last_pos.z
		local v = math.sqrt(dx * dx + dy * dy + dz * dz) / (t - last_at)
		if v < 150 then -- not a teleport
			moved_speed = moved_speed + (v - moved_speed) * 0.5
		end
	end
	last_pos, last_at = p, t
	return moved_speed
end

local function vitals(g)
	local hp = g and share(g.hp, g.max) or relay_hp
	if hp then
		put("hp", hp)
	end
	local down = has(health, "is_down") and try(health.is_down) == true
	if g and g.dead == true then
		down = true
	end
	put("dead", down or data.xd == true)
	if has(armour, "get") then
		local now_, most = try(armour.get)
		if type(now_) == "number" then
			put("ar", share(now_, (type(most) == "number" and most > 0) and most or 100))
		end
	end
	if has(stamina, "get") then
		local v, most = try(stamina.get)
		local s = share(v, most)
		if s then
			put("st", s)
		end
	end
end

local lights_at = 0
local lights_cache = 0
local function vehicle(g)
	local c = g and type(g.car) == "table" and g.car or nil
	local inside = c ~= nil or (not g and has(car, "model") and try(car.model) ~= nil)
	if not inside then
		put("car", false)
		return
	end
	local fuel = has(car, "fuel") and try(car.fuel) or nil
	if type(fuel) == "number" then
		fuel = fuel * 100
	elseif c and type(c.fuel) == "number" then
		fuel = c.fuel
	else
		fuel = -1
	end
	local body = has(car, "health") and try(car.health) or nil
	body = type(body) == "table" and type(body.body) == "number" and body.body * 100 or (c and type(c.body) == "number" and c.body / 10) or -1
	local driver = (c and c.driver == true) or (not c)
	-- The lights read up to 200 ms old: four times a second is plenty.
	if driver and now() - lights_at > 0.25 and has(car, "lights") then
		lights_at = now()
		local l = try(car.lights)
		lights_cache = type(l) == "table" and ((l.high_beams and 2) or (l.headlights and 1) or 0) or 0
	elseif not driver then
		lights_cache = 0
	end
	local speed = c and tonumber(c.speed) or speed_from_moving()
	local doors_locked = false
	if c and c.net and c.net ~= 0 and has(entity_data, "get") then
		doors_locked = try(entity_data.get, tonumber(c.net) or c.net, "locked") == true
	end
	put("car", {
		s = math.floor((speed or 0) * 10 + 0.5) / 10,
		f = math.floor(fuel + 0.5),
		e = c and c.engine == true or (not c and (speed or 0) > 0.5),
		li = lights_cache,
		lk = doors_locked,
		b = math.floor(body + 0.5),
		dr = driver,
	})
end

-- The camera's way, as a compass bearing: 0 north, 90 east.
local function heading()
	local cam = has(camera, "get") and try(camera.get) or nil
	local h = type(cam) == "table" and tonumber(cam.heading) or nil
	if not h then
		local _, r = my_pos()
		h = r and tonumber(r.heading) or 0
	end
	put("hd", math.floor(((360 - h) % 360) * 10 + 0.5) / 10)
end

-- The range once the voice resource says it ("voice:range"); true: running, range unknown.
local voice_on = false
local voice_range = nil
net.on("voice:range", function(label)
	if type(label) == "string" then
		voice_range = string.lower(label)
		if voice_on then
			put("vr", voice_range)
			flush()
		end
	end
end)

local function radio()
	if voice_on and has(voice, "radio_held") then
		put("rad", try(voice.radio_held) == true)
	end
end

local function paused()
	local p = type(IsTitleOverlayOpen) == "function" and try(IsTitleOverlayOpen) == true
	put("paused", p)
	if has(hud, "visible") then
		put("gameHud", try(hud.visible) == true)
	end
end

if type(on) == "function" then
	on("hud_changed", function(visible)
		put("gameHud", visible == true)
		flush()
	end)
end

---------------------------------------------------------------------------
-- Slower: the street, the postal, the gun, the clock
---------------------------------------------------------------------------

local function location()
	local p = my_pos()
	local loc = { st = data.loc and data.loc.st or false, cr = false, ar = false, pc = false }
	if has(map, "location") then
		local l = try(map.location)
		if type(l) == "table" then
			loc.st = type(l.street) == "string" and l.street or false
			loc.cr = type(l.cross) == "string" and l.cross or false
		end
	end
	local postal = type(Config.postal) == "table" and Config.postal or nil
	if p and postal and type(postal.resource) == "string" then
		local ok, near = pcall(call, postal.resource, postal.fn or "nearest", p.x, p.y)
		if ok and type(near) == "table" then
			local code = near.code or near.postal
			loc.pc = code ~= nil and text_of(code, 16) or false
			loc.ar = text_of(near.area, 48) or false
		elseif ok and (type(near) == "string" or type(near) == "number") then
			loc.pc = text_of(near, 16)
		end
	end
	put("loc", loc)
end

local function gun()
	local w = has(weapon, "current") and try(weapon.current) or nil
	if type(w) ~= "string" or w == UNARMED then
		put("ammo", false)
		return
	end
	local have = has(ammo, "count") and try(ammo.count) or nil
	if type(have) ~= "number" then
		put("ammo", false) -- a knife, a bat: nothing to count
		return
	end
	local clip = has(ammo, "clip") and try(ammo.clip) or nil
	put("ammo", {
		c = type(clip) == "number" and clip or have,
		t = type(clip) == "number" and math.max(0, have - clip) or false,
		w = type(Config.weapons) == "table" and Config.weapons[string.lower(w)] or false,
	})
end

local function clock(g)
	local self = me()
	put("id", self and self.id or false)
	local session = type(roster_session) == "function" and try(roster_session) or nil
	put("ping", type(session) == "table" and whole(session.latency) or false)
	if g and type(g.hour) == "number" and type(g.minute) == "number" then
		put("clk", string.format("%02d:%02d", math.floor(g.hour) % 24, math.floor(g.minute) % 60))
	end
end

-- Without the voice resource the icon goes; with it, it asks for the range once.
local function voice_check()
	local was = voice_on
	voice_on = running(Config.voice)
	if not voice_on then
		put("vr", false)
		return
	end
	put("vr", voice_range or true)
	if not was then
		net.emit("voice:ask")
	end
end

net.on(PREFIX .. "players", function(n)
	put("pl", tonumber(n))
	flush()
end)
net.on(PREFIX .. "counts", function(j, g)
	put("cnt", { j = tonumber(j) or false, g = tonumber(g) or false })
	flush()
end)

---------------------------------------------------------------------------
-- The clocks
---------------------------------------------------------------------------

local ticks = 0
local last_game = nil
set_interval(50, function()
	ticks = ticks + 1
	if ticks % 200 == 0 and mode == nil then
		set_mode(running("xel_core") and "xel" or "none") -- the server never said: decide here
	end
	if not loaded then
		if ticks % 10 == 0 then
			paused()
			flush()
		end
		return
	end
	local inside = data.car ~= false and data.car ~= nil
	-- 20 times a second in a car (the speedometer), 10 on foot.
	if inside or ticks % 2 == 0 then
		last_game = game()
		vehicle(last_game)
		heading()
	end
	if ticks % 2 == 0 then
		vitals(last_game)
		radio()
		paused()
	end
	if ticks % 10 == 0 then
		location()
		gun()
		clock(last_game)
	end
	if ticks % 200 == 0 then
		voice_check()
	end
	flush()
end)

---------------------------------------------------------------------------
-- The menu: focus, and the keys the page may not get itself
---------------------------------------------------------------------------

local typing, typing_since = false, 0
local function set_typing(on_)
	if typing ~= on_ then
		typing, typing_since = on_, now()
		-- The game gets nothing while the menu is up; this side still reads the keys.
		if has(input, "capture") then
			try(input.capture, on_)
		end
		if has(input, "text") then
			try(input.text, on_)
		end
	elseif on_ and has(input, "text") then
		-- Claimed again: the platform drops a claim when the page's focus is taken back.
		try(input.text, true)
	end
end

focus = function()
	if not has_page then
		return
	end
	local want = open and works
	if want ~= (try(IsNuiFocused) == true) then
		set_typing(false)
		if want and busy() then
			return -- the console or a menu of the platform is open: later
		end
		if want then
			try(SetNuiFocusKeepInput, true)
		end
		try(SetNuiFocus, want, want)
	end
	set_typing(want)
end

local function set_open(on_, edit)
	if on_ and not works then
		ui.notify(Config.text.noPage, 5000)
		return
	end
	open = on_
	opened_at = now()
	send({ action = "menu", open = on_, edit = edit == true })
	focus()
end

set_interval(700, function()
	if open then
		focus()
	end
end)

local HANDED = { "left", "right", "up", "down" }
local function key_ok(k)
	return type(k) == "string" and k ~= "" and has(input, "has_key") and try(input.has_key, k) == true
end
local menuKey = key_ok(Config.keys.menu) and Config.keys.menu or ""
local toggleKey = key_ok(Config.keys.toggle) and Config.keys.toggle or ""

local function save_and_tell(note)
	keep()
	game_parts()
	send({ action = "settings", settings = settings })
	if note then
		ui.notify(note, 3500)
	end
end

local function locked(path)
	if type(Config.lock) ~= "table" then
		return false
	end
	for _, l in ipairs(Config.lock) do
		if l == path or (type(l) == "string" and string.sub(path, 1, #l + 1) == l .. ".") then
			return true
		end
	end
	return false
end

local function toggle_visible()
	if locked("visible") then
		ui.notify(Config.text.locked, 3500)
		return
	end
	settings.visible = not settings.visible
	save_and_tell(settings.visible and Config.text.shown or Config.text.hidden)
end

on("tick", function()
	if open then
		if typing and now() - typing_since >= 0.15 then
			local text = has(input, "typed") and try(input.typed) or ""
			local pressed = {}
			for _, key in ipairs(HANDED) do
				if try(input.pressed, key) == true then
					table.insert(pressed, key)
				end
			end
			if (type(text) == "string" and text ~= "") or #pressed > 0 then
				send({ action = "typed", text = type(text) == "string" and text or "", keys = pressed, shift = try(input.down, "shift") == true })
			end
		end
		if menuKey ~= "" and now() - opened_at >= 0.3 and try(input.pressed, menuKey) == true then
			set_open(false)
		end
		return
	end
	if (menuKey == "" and toggleKey == "") or busy() then
		return
	end
	if menuKey ~= "" and try(input.pressed, menuKey) == true then
		set_open(true)
	elseif toggleKey ~= "" and loaded and try(input.pressed, toggleKey) == true then
		toggle_visible()
	end
end)

---------------------------------------------------------------------------
-- /hud
---------------------------------------------------------------------------

local function reset()
	settings = lock(clean(Config.defaults, {}))
	save_and_tell(Config.text.reset)
end

register_command(Config.command, function(_, args)
	local word = string.lower(args and args[1] or "")
	if word == "" or word == "menu" or word == "settings" then
		set_open(not open)
	elseif word == "edit" or word == "move" or word == "layout" then
		set_open(true, true)
	elseif word == "toggle" or word == "on" or word == "off" then
		if (word == "on" and settings.visible) or (word == "off" and not settings.visible) then
			return
		end
		toggle_visible()
	elseif word == "cinema" or word == "cinematic" then
		if locked("cinema.on") then
			ui.notify(Config.text.locked, 3500)
			return
		end
		settings.cinema.on = not settings.cinema.on
		save_and_tell(settings.cinema.on and Config.text.cinemaOn or Config.text.cinemaOff)
	elseif word == "reset" then
		reset()
	else
		ui.notify(Config.text.usage, 6000)
	end
end, {
	help = Config.text.help,
	usage = "/" .. Config.command .. " [edit | toggle | cinema | reset]",
	details = { "edit: move the parts of the HUD", "toggle: the whole HUD on or off", "cinema: black bars for clips", "reset: back to the server's look" },
	complete = { { "edit", "toggle", "cinema", "reset" } },
})

---------------------------------------------------------------------------
-- From the page
---------------------------------------------------------------------------

if has_page then
	local function route(name, fn)
		RegisterNUICallback(name, function(body, cb)
			cb({ ok = true })
			fn(type(body) == "table" and body or {})
		end)
	end
	route("ready", function()
		works = true
		everything()
		focus()
	end)
	route("save", function(body)
		if type(body.settings) ~= "table" then
			return
		end
		local ok, text = pcall(json.encode, body.settings)
		if not ok or #text > 16384 then
			return
		end
		settings = lock(clean(Config.defaults, body.settings))
		keep()
		game_parts()
	end)
	route("close", function()
		if open then
			open = false
			focus()
		end
	end)
	route("reset", reset)
	if type(on) == "function" then
		on("nui_unloaded", function()
			works = false
		end)
	end
	try(SetNuiPersistent, true) -- loads it now and keeps it
end

---------------------------------------------------------------------------
-- For other resources: call("elcon_hud", "hide", "why") while a screen of theirs is up
---------------------------------------------------------------------------

local function hidden_changed()
	put("ext", next(hidden_by) ~= nil)
	game_parts()
	flush()
end
provide("hide", function(why)
	hidden_by[tostring(why or "other")] = true
	hidden_changed()
	return true
end)
provide("show", function(why)
	hidden_by[tostring(why or "other")] = nil
	hidden_changed()
	return true
end)
provide("visible", function()
	return loaded and settings.visible == true and next(hidden_by) == nil
end)
provide("set", set_from)
net.on(PREFIX .. "set", function(key, value)
	set_from(key, value)
end)

on("resource_stopping", function()
	set_typing(false)
	if has_page and open then
		try(SetNuiFocus, false, false)
	end
end)

-- Start: the server answers with where the data comes from (and the player count). XEL,
-- if it runs, sends the character again by itself after its own hello.
voice_check()
if Config.framework == "xel" or Config.framework == "none" then
	set_mode(Config.framework)
end
net.emit(PREFIX .. "hello")
