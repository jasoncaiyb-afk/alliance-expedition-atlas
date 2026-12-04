-- Run from the extracted add-on directory with Lua 5.1.
local ns, frames, timers = {}, {}, {}
local who = { faction = "Alliance", class = 5, race = 1 }
local active, completed, ready, restricted, history = {}, {}, {}, {}, {}
local checks, combinations = 0, 0
local function check(value, message)
    assert(value, message)
    checks = checks + 1
end
function UnitFactionGroup() return who.faction end
function UnitRace() return "测试种族", "Race", who.race end
function UnitClass() return "测试职业", "Class", who.class end
function UnitLevel() return 60 end
local secret = {}
function issecretvalue(value) return value == secret end
C_QuestLog = {
    IsOnQuest = function(id) return active[id] or false end,
    IsQuestFlaggedCompleted = function(id)
        if restricted[id] then return secret end
        return completed[id] or false
    end,
    ReadyForTurnIn = function(id) return ready[id] or false end,
    GetAllCompletedQuestIDs = function() return history end,
}
local methods = {}
for _, method in ipairs({
    "SetFrameStrata", "SetToplevel", "SetClampedToScreen", "SetMovable", "EnableMouse", "RegisterForDrag",
    "StartMoving", "StopMovingOrSizing", "SetJustifyH", "SetJustifyV", "SetNonSpaceWrap", "SetWordWrap",
    "SetColorTexture", "SetVertexColor", "SetTextColor", "SetAlpha", "SetDesaturated", "EnableMouseWheel",
    "SetOrientation", "SetMinMaxValues", "SetValueStep", "ClearAllPoints", "SetAllPoints", "SetPoint",
    "SetScale", "SetScrollChild", "UpdateScrollChildRect", "SetThumbTexture",
}) do methods[method] = function() end end
function methods:Show() self.visible = true end
function methods:Hide() self.visible = false end
function methods:IsShown() return self.visible end
function methods:SetShown(v) self.visible = v end
function methods:SetEnabled(v) self.enabled=v end
function methods:SetSize(w,h) self.width,self.height=w,h end
function methods:SetWidth(w) self.width=w end
function methods:SetHeight(h) self.height=h end
function methods:GetWidth() return self.width or 764 end
function methods:GetHeight() return self.height or 470 end
function methods:SetTexture(t) self.texturePath=t end
function methods:SetText(t) self.caption=t end
function methods:GetText() return self.caption end
function methods:GetStringHeight() return 16 * math.max(1, math.ceil(#(self.caption or "")/math.max(4,(self.width or 600)/6))) end
function methods:SetScript(k,v) self.scripts[k]=v end
function methods:RegisterEvent(k) self.events[k]=true end
function methods:RegisterUnitEvent(k) self.events[k]=true end
function methods:SetValue(v) self.value=v; if self.scripts.OnValueChanged then self.scripts.OnValueChanged(self,v) end end
function methods:GetValue() return self.value or 0 end
function methods:SetVerticalScroll(v) self.scroll=v end
function methods:GetVerticalScroll() return self.scroll or 0 end
function methods:AddMessage(s) self.lastMessage=s end
function CreateFrame(kind,name,parent,template)
    local f=setmetatable({type=kind,parent=parent,template=template,scripts={},events={},visible=true},{__index=methods})
    if name then _G[name]=f end
    frames[#frames+1]=f
    return f
end
function methods:CreateTexture() return CreateFrame("Texture",nil,self) end
function methods:CreateFontString() return CreateFrame("Font",nil,self) end
function methods:GetThumbTexture() return self:CreateTexture() end
UIParent = CreateFrame("Frame")
UIParent:SetSize(1440,900)
UISpecialFrames, SlashCmdList, DEFAULT_CHAT_FRAME = {}, {}, CreateFrame("Frame")
C_Timer = { After=function(_,f) timers[#timers+1]=f end }
local function emit(event,id)
    for _,f in ipairs(frames) do if f.events[event] then f.scripts.OnEvent(f,event,id) end end
    while #timers > 0 do table.remove(timers,1)() end
end
for line in io.lines("ForeverDungeonQuests.toc") do
    local fname=line:match("^%s*([%w_-]+%.lua)")
    if fname then assert(loadfile(fname))("ForeverDungeonQuests",ns) end
end
local function visible(f) return f and f.visible and (not f.parent or visible(f.parent)) end
local function find(test)
    for _,f in ipairs(frames) do if visible(f) and test(f) then return f end end
end
local function click(f)
    assert(f and f.enabled~=false and f.scripts.OnClick,"interactive element missing or disabled")
    f.scripts.OnClick(f)
end
local function snapshot() return ns.Snapshot(ns.Selected()) end
local function row(id)
    for _,r in ipairs(snapshot().rows) do if r.id==id then return r end end
end
local function sub(r,id)
    for _,s in ipairs(r.steps) do if s.id==id then return s end end
end
local function focus(r) return r.steps[r.currentStep] end
local function selectKrol()
    check(ns.Select("kroldok"),"select dungeon")
end
selectKrol()
check(#snapshot().rows==0 and snapshot().message,"cold log is not interpreted as missing")
emit("PLAYER_LOGIN")
emit("QUEST_LOG_UPDATE")
local key="twilight-relics"
local r=row(key)
check(r.state=="missing" and focus(r).id==94879,"first pickup")
check(focus(r).start:find("河林",1,true) and focus(r).start:find("艾什",1,true),"verified NPC and area")
check(#r.steps==9 and snapshot().missing==4 and snapshot().unknown==1,"nine substeps, four missing groups and one unverified")
check(sub(r,94888).number==sub(r,94889).number and sub(r,94982).number==sub(r,94983).number,"parallel branches share stage")
check(not row(94982) and not row(94983),"no duplicate top-level members")
active[94886]=true
r=row(key)
check(r.state=="active" and focus(r).id==94886 and sub(r,94879).state=="done","outdoor prerequisite counts as in progress")
active={}; completed={[94879]=true,[94886]=true,[94888]=true}
r=row(key)
check(focus(r).id==94889 and sub(r,94890).locked,"both parallel prerequisites are required")
completed[94889],completed[94890]=true,true
active[94982]=true
r=row(key)
check(r.state=="active" and focus(r).id==94982 and r.detail:find("1 项",1,true),"one active branch and one available sibling")
check(sub(r,94982).objective and sub(r,94982).image and sub(r,94982).mapMarkers,"target, real map texture and marker")
check(not sub(r,94879).image,"outdoor prerequisite should not inherit a dungeon map")
ready[94982]=true
check(focus(row(key)).status=="待交付","ready for turn-in not delivered")
active,ready={},{}
emit("QUEST_TURNED_IN",94982)
r=row(key)
check(r.state=="missing" and focus(r).id==94983,"partial delivery does not complete both branches")
history={94983}
r=row(key)
check(r.state=="done" and sub(r,94983).state=="done","character history from before installation")
restricted[96771]=true
check(row(96771).state=="unknown","restricted flag excluded from missing")
restricted={}
active[94969]=true
check(row(94969).state=="active","observed undocumented quest overrides uncertain catalogue")
active={}
local questCommand=SlashCmdList.FOREVERDUNGEONQUESTS
questCommand("克罗多克要塞")
local function header() return find(function(f)return f.questID==key end) end
click(header())
local function detail() return find(function(f)return f.expandedID==key end) end
r=row(key)
local index
for i,s in ipairs(r.steps) do if s.id==94982 then index=i end end
click(detail().steps[index])
check(detail().map.texture.texturePath==sub(r,94982).image,"step click uses correct map")
click(detail().mapToggle)
check(detail().mapToggle.caption=="返回步骤","zoom")
click(detail().mapToggle)
click(detail().steps[1])
check(not visible(detail().map),"first pickup must not show a different step's map")
emit("QUEST_LOG_UPDATE")
check(detail()~=nil,"expanded state survives journal refresh")
click(header())
check(not detail(),"collapse")
questCommand("ragefire")
check(ns.Selected().id=="ragefire" and not detail(),"switch selected dungeon")
questCommand(""); check(not ForeverDungeonQuestsPanel:IsShown(),"slash toggles panel")
questCommand(""); check(ForeverDungeonQuestsPanel:IsShown(),"reopen")
local function allows(mask, bit) return not mask or mask==0 or math.floor(mask/bit)%2==1 end
local grouped=0
check(ns.Select("brd"),"select Blackrock Depths")
completed,active,ready={},{},{}
r=row("essence-of-flame")
check(focus(r).id==4023 and r.firstStart:find("燃烧平原",1,true),"short route suggested from a fresh start")
completed[3441]=true
r=row("essence-of-flame")
check(focus(r).id==3442 and r.firstStart:find("灼热峡谷",1,true),"existing long route kept")
completed={[4023]=true}
r=row("essence-of-flame")
check(focus(r).id==4024 and r.stageCount==2,"short route stage count")
completed={[4024]=true}
r=row("essence-of-flame")
check(r.state=="done" and focus(r).id==4024 and not r.detail:find("后续",1,true),"terminal history does not recommend obsolete prerequisites")
check(ns.Select("alcaz"),"select Alcaz")
for _,choice in ipairs({96377,96379}) do
    completed={[96335]=true,[96337]=true,[choice]=true}
    r=row("state-secrets"); check(r.state=="done","either branch satisfies an alternative")
end
check(ns.Select("scholomance"),"select Scholomance")
completed={[8961]=true}
check(not row("valthalaks-amulet"),"old dungeon set progress must not restore the retired group")
completed={}
questCommand("通灵学院")
local plagueKey="plagued-hatchlings"
click(find(function(f) return f.questID==plagueKey end))
local function plagueMap() return find(function(f) return f.expandedID==plagueKey end) end
local function verifyFloor(filename,label)
    local view=plagueMap()
    check(visible(view.map) and view.pageLabel.caption==label,"visible Scholomance map and floor number")
    check(view.map.texture.texturePath=="Interface\\AddOns\\ForeverDungeonQuests\\Maps\\TGA\\"..filename,
        "explicit Scholomance texture for "..label)
end
verifyFloor("scholomance.tga","1 / 2")
-- QuestieDB Forever v1.1.9: descendants of the sixteen class/faction T0.5 starters.
local retired = { [8977]=true, [8978]=true, [9032]=true,
                  [96075]=true, [96076]=true, [96087]=true, [96088]=true }
for _,range in ipairs({{8905,8970},{8985,8992},{8994,9022}}) do
    for id=range[1],range[2] do retired[id]=true end
end
for id in pairs(retired) do
    check(not ns.chainQuests[id] and not ns.questNames[id] and not ns.objectives[id],
        "retired quest remains in add-on details: "..id)
end
check(plagueMap().prevPage.enabled==false and plagueMap().nextPage.enabled,"first-floor navigation")
click(plagueMap().nextPage)
verifyFloor("scholomance_2.tga","2 / 2")
check(plagueMap().prevPage.enabled and plagueMap().nextPage.enabled==false,"last-floor navigation")
click(plagueMap().mapToggle)
check(plagueMap().mapToggle.caption=="返回步骤","zoom Scholomance")
verifyFloor("scholomance_2.tga","2 / 2")
click(plagueMap().prevPage)
verifyFloor("scholomance.tga","1 / 2")
click(plagueMap().mapToggle)
verifyFloor("scholomance.tga","1 / 2")
for _,d in ipairs(ns.dungeons) do
    local owners={}
    for _,q in ipairs(d.quests) do check(not retired[q.id],"retired dungeon quest: "..q.id) end
    for _,g in ipairs(ns.chainsByDungeon[d.id] or {}) do
        grouped=grouped+1
        for _,id in ipairs(g.steps) do check(not retired[id],"retired chain step: "..id) end
        for _,id in ipairs(g.members) do check(not owners[id],"duplicate member "..id.." in "..d.id); owners[id]=g end
    end
    for _,faction in ipairs({"Alliance","Horde"}) do
        for _,classID in ipairs({1,2,3,4,5,7,8,9,11}) do
            who.faction,who.class,who.race=faction,classID,(faction=="Alliance" and 1 or 2)
            check(ns.Select(d.id),"select")
            local s=snapshot()
            check(s.missing+s.active+s.done+s.unknown==#s.rows,"exclusive summary counts")
            local seen={}
            for _,entry in ipairs(s.rows) do
                check(not seen[entry.id] and #entry.steps>0 and focus(entry),"unique row with focus")
                seen[entry.id]=true
                for _,step in ipairs(entry.steps) do
                    local q=ns.chainQuests[step.id]
                    check(not q or ((not q.faction or q.faction==faction) and allows(q.classMask,2^(classID-1))),"wrong faction/class")
                    check(type(step.number)=="number" and step.number>=1,"valid stage")
                end
            end
            combinations=combinations+1
        end
    end
end
check(#ns.dungeons==28 and combinations==504,"28 dungeons x 2 factions x 9 classes")
local function textureExists(path)
    local short=path:match("^Interface\\AddOns\\ForeverDungeonQuests\\Maps\\TGA\\([%w_%-]+%.tga)$")
    if not short then return false end
    local file=io.open("Maps/TGA/"..short,"rb")
    if not file then return false end
    file:close()
    return true
end
local function checkGuide(guide)
    if guide.image then check(textureExists(guide.image),"map path "..guide.image) end
    if guide.pin then check(guide.pin.x>=0 and guide.pin.x<=1 and guide.pin.y>=0 and guide.pin.y<=1,"normalized map pin") end
    for _,page in ipairs(guide.pages or {}) do check(textureExists(page.image),"map page "..page.image) end
    for _,override in pairs(guide.byDungeon or {}) do checkGuide(override) end
end
for _,d in ipairs(ns.dungeons) do
    local map=ns.dungeonMaps[d.id]
    check(map and map.image and #map.pages>0,"catalogued dungeon has at least one map")
    checkGuide(map)
    for _,q in ipairs(d.quests) do
        local guide=ns.objectives[q.id]
        check(guide and type(guide.text)=="string" and #guide.text>0,"quest hint for "..q.id)
        checkGuide(guide)
    end
end
local custom = {id="qa",name="测试",quests={
    {id=100001,name="联盟天裔",raceMask=4294967296,start="A"},
    {id=100002,name="部落天裔",raceMask=8589934592,start="B"},
    {id=100003,name="等价任务",alternateIDs={100004},start="C"},
    {id=100005,name="互斥任务",exclusive={100006},start="D"},
}}
who.class,who.race,who.faction=5,95,"Alliance"
active={[100004]=true,[100006]=true}; completed={}; ready={[100004]=true}
local function customRows()
    local out={}
    for _,v in ipairs(ns.Snapshot(custom).rows) do out[v.id]=v end
    return out
end
local filter=customRows()
check(filter[100001] and not filter[100002] and not filter[100005],"64-bit race and exclusivity")
check(filter[100003].status=="待交付","active alias recognized")
who.race,who.faction=96,"Horde"
filter=customRows()
check(filter[100002] and not filter[100001],"other 64-bit race")
who.race,who.class,who.faction=5,2,"Horde"
active,completed,ready={},{},{}
local moonbladeTargets=0
for _,d in ipairs(ns.dungeons) do
    local g=ns.objectives[95036].byDungeon[d.id]
    for _,q in ipairs(d.quests) do
        if q.id==95036 then
            moonbladeTargets=moonbladeTargets+1
            check(ns.Select(d.id),"select shared quest dungeon")
            local node=sub(row("route-95036"),95036)
            check(g and node.objective==g.text,"location hint belongs to selected dungeon")
            if g.image and g.image:find("sfk_top") then check(node.objective:find("银锭",1,true),"Shadowfang item in correct room") end
        end
    end
end
check(moonbladeTargets==3,"all three Moonkissed Blade target dungeons")
print(string.format("PASS: %d assertions; %d dungeon/faction/class combinations; %d multi-step groups. Native Lua 5.1 add-on entry points and simulated client UI events.",checks,combinations,grouped))
