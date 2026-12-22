-- What elcon_hud reads of the game several times a second. A FiveM-style resource because
-- FasterMP gives health, the car's speed and the clock only to those.
--
-- exports.elcon_hud_game:read(), from elcon_hud: call("elcon_hud_game", "read")
--   { hp, max, dead, talk, hour, minute, car = { speed (m/s), driver, engine, fuel (0-100),
--     body (0-1000), class, net } } -- car absent on foot; nil before there is a player.

local function on_(fn, ...)
    if type(fn) ~= "function" then
        return nil
    end
    local ok, a, b = pcall(fn, ...)
    if ok then
        return a, b
    end
    return nil
end

exports("read", function()
    local ped = on_(PlayerPedId)
    if not ped or ped == 0 then
        return nil
    end
    local out = {}
    out.hp = on_(GetEntityHealth, ped)
    local most = on_(GetEntityMaxHealth, ped)
    if (not most or most <= 0) and GetPedMaxHealth then
        most = on_(GetPedMaxHealth, ped)
    end
    out.max = most
    out.dead = on_(IsPedDeadOrDying, ped, true) == true
    if NetworkIsPlayerTalking and PlayerId then
        out.talk = on_(NetworkIsPlayerTalking, PlayerId()) == true
    end
    out.hour = on_(GetClockHours)
    out.minute = on_(GetClockMinutes)

    local veh = on_(GetVehiclePedIsIn, ped, false)
    if veh and veh ~= 0 then
        local car = {}
        car.speed = on_(GetEntitySpeed, veh) or 0
        car.driver = on_(GetPedInVehicleSeat, veh, -1) == ped
        car.engine = on_(GetIsVehicleEngineRunning, veh) == true
        car.fuel = on_(GetVehicleFuelLevel, veh)
        car.body = on_(GetVehicleBodyHealth, veh)
        car.class = on_(GetVehicleClass, veh)
        car.net = on_(NetworkGetNetworkIdFromEntity, veh)
        out.car = car
    end
    return out
end)
