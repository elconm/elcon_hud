-- elcon_hud, the server: which framework runs, how many players are on, how many of each
-- job are on duty and of each gang are on (XEL, only when the config shows those), and
-- health for a game whose elcon_hud_game helper isn't answering. Nothing is saved:
-- settings stay in each player's game.

local PREFIX = "elcon_hud:"

-- `call` answers "<name> is not running" for a resource that isn't; anything else means it is.
local function running(name)
	local ok, value, why = pcall(call, name, "elcon_hud_probe")
	if not ok then
		return false
	end
	if value ~= nil then
		return true
	end
	return not (type(why) == "string" and string.find(why, "is not running", 1, true) ~= nil)
end

local function framework()
	local f = Config.framework
	if f == "xel" or f == "none" then
		return f
	end
	return running("xel_core") and "xel" or "none"
end

-- Every game is told when xel_core starts or stops (auto).
local mode = framework()
set_interval(10000, function()
	local m = framework()
	if m ~= mode then
		mode = m
		net.emit(-1, PREFIX .. "mode", m)
	end
end)

---------------------------------------------------------------------------
-- Players on the server
---------------------------------------------------------------------------

local count = -1
local function tell_count(target)
	local n = #players()
	if target then
		net.emit(target, PREFIX .. "players", n)
	elseif n ~= count then
		count = n
		net.emit(-1, PREFIX .. "players", n)
	end
end
set_interval(5000, function()
	tell_count(nil)
end)

---------------------------------------------------------------------------
-- On duty in the same job, on in the same gang
---------------------------------------------------------------------------

local show = type(Config.job.counts) == "table" and Config.job.counts or {}
local told = {} -- player -> what they were last told

local function counts(only)
	if not (show.job or show.gang) or mode ~= "xel" then
		return
	end
	local jobs, gangs = {}, {}
	local list = XEL.getPlayers()
	for _, p in ipairs(list) do
		if type(p.job) == "table" and p.job.onDuty then
			jobs[p.job.name] = (jobs[p.job.name] or 0) + 1
		end
		if type(p.gang) == "table" and p.gang.name and p.gang.name ~= "none" then
			gangs[p.gang.name] = (gangs[p.gang.name] or 0) + 1
		end
	end
	for _, p in ipairs(list) do
		if p.source and (not only or only == p.source) then
			local j = show.job and type(p.job) == "table" and (jobs[p.job.name] or 0) or false
			local g = show.gang and type(p.gang) == "table" and p.gang.name ~= "none" and (gangs[p.gang.name] or 0) or false
			local key = tostring(j) .. "/" .. tostring(g)
			if told[p.source] ~= key or only then
				told[p.source] = key
				net.emit(p.source, PREFIX .. "counts", j, g)
			end
		end
	end
end
set_interval(10000, function()
	counts(nil)
end)
XEL.on("jobChanged", function()
	counts(nil)
end)
XEL.on("gangChanged", function()
	counts(nil)
end)

-- A game whose HUD just started: what it can't know by itself.
net.on(PREFIX .. "hello", function(src)
	local m = framework() -- fresh: xel_core may have started after this resource
	if m ~= mode then
		mode = m
		net.emit(-1, PREFIX .. "mode", m)
	end
	net.emit(src, PREFIX .. "mode", m)
	tell_count(src)
	counts(src)
end)
net.limit(PREFIX .. "hello", 4, 10000)
net.limit(PREFIX .. "relay", 6, 10000)

-- For other server scripts: call("elcon_hud", "set", playerId, "job", { label = ..., ... }),
-- the same keys as the game's call("elcon_hud", "set", ...) (README).
provide("set", function(id, key, value)
	if type(id) ~= "number" or not player(id) then
		return false, "no such player"
	end
	net.emit(id, PREFIX .. "set", key, value)
	return true
end)

---------------------------------------------------------------------------
-- Health from the server, for a game without the helper
---------------------------------------------------------------------------

local relay = {} -- player -> true
local last = {}
net.on(PREFIX .. "relay", function(src, on_)
	if on_ == true then
		relay[src] = true
	else
		relay[src], last[src] = nil, nil
	end
end)

set_interval(250, function()
	for id in pairs(relay) do
		local p = player(id)
		if not p then
			relay[id], last[id] = nil, nil
		elseif type(p.health) == "number" and type(p.max_health) == "number" and p.max_health > 0 then
			local v = math.floor(math.max(0, math.min(1, p.health / p.max_health)) * 100 + 0.5)
			if v ~= last[id] then
				last[id] = v
				net.emit(id, PREFIX .. "hp", v)
			end
		end
	end
end)

on("player_left", function(p)
	relay[p.id], last[p.id], told[p.id] = nil, nil, nil
end)
