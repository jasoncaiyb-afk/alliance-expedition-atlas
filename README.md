# 联盟远征手册

《魔兽世界》国服无限服联盟 40–60 级攻略。仓库根目录是可直接用于 GitHub Pages 的静态网站。

## 阅读与修订

访客无需登录。打开或刷新页面时，浏览器读取随站发布的基础攻略，并通过 GitHub 公共接口查询 main 分支的 data/editorial.json。接口受限或网络超时时，页面使用本站已经部署的快照或浏览器上一次成功读取的快照，选择已初始化、代数最高的一份。无法确认最新版本时，页面会显示提示；首次访问没有可用快照时仍可以阅读基础攻略。

每位访客的任务勾选保存在当前设备和浏览器。同一任务在练级路线、地图补漏和副本页使用同一个编号。备用站与主站分别保存进度。

## 维护

站长从页脚「在线主站」进入主站编辑。同步发布流程将主站已保存的修订写入本仓库的 data/editorial.json，备用站在下次打开或刷新时读取。此文件存放完整修订快照。初始文件的 initialized 为 false；正式快照的 initialized 为 true，generation 按发布次序递增。每次快照包含截至该次发布的全部 changes。

基础攻略在 data 目录，后续批量更新时请保留已有记录的 id。quests.json 和 dungeons.json 存放任务与副本关系，routes.json 存放路线步骤。loot.json 区分每一条物品来源，gear.json 存放装备提升建议。coverage.json 说明收录范围。

## 发布

把仓库内容推送到 main 分支，在仓库的 **Settings → Pages** 选择 **Deploy from a branch**，来源选择 **main / (root)**。GitHub 首次部署完成后，Pages 页面会显示公开网址。
