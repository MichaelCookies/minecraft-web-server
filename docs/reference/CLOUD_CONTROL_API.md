# 云端宿主机底层控制与采集接口

本文件记录云端宿主机（`<your-cloud-host>`）内部运行的两个基础设施容器接口，供主站后端 `web_server` 通过只读采样或受控内网代理对接。**主站自身的 `/api/*` 全量 HTTP 契约见 [WEB_API.md](./WEB_API.md)。**

## 一、内网状态采集容器（`minecraft-site-api`）

容器仅接入 Docker 内网 `minecraft-site-data`，云端 `web_server` 通过环境变量 `PUBLIC_STATUS_URL=http://minecraft-site-api:8080/api/v1/status` 与 `PUBLIC_HISTORY_URL=http://minecraft-site-api:8080/api/v1/history` 只读拉取。

| 方法与路径 | 返回内容 |
|---|---|
| `GET /api/v1/status` | 状态快照、采样时间、两个游戏的实际状态与资源采样 |
| `GET /api/v1/history` | 每分钟采样，滚动保留最近 24 小时，仅含实际记录 |
| `GET /api/v1/content` | 旧静态期遗留只读内容端点 |

字段语义：
- `availability`：`ready` 表示游戏健康且协议查询成功；`standby` 表示备用实例未运行；`starting` 表示正在启动或等待切换；`unavailable` 表示期望运行但当前不能确认就绪。数据超过 `staleSeconds` 时前端不再把旧的 `ready` 显示为在线。
- `cpuPercent` 是该游戏占整机总 CPU 容量的百分比；`memoryUsedMiB` 扣除 `inactive_file` 文件缓存，不是整台宿主机总使用量。`observation=server` 表示服务器内部观测。

## 二、宿主机受保护控制服务（`minecraft-control`）

宿主机入口：`http://127.0.0.1:18081`（容器内监听 `8081`，Compose 仅发布到宿主机回环地址）。要求 Bearer 令牌认证。

令牌仅存于云端服务器 `/srv/minecraft/control/secrets/admin-token`（权限 `0600`）。**浏览器页面与本地开发工作台严禁持有该令牌。**

| 方法与路径 | 用途 |
|---|---|
| `GET /v1/status` | 管理状态，含内部错误与备份时间 |
| `POST /v1/jobs` | 创建异步任务，返回 `202` 和任务编号 |
| `GET /v1/jobs` | 最近 100 个任务 |
| `GET /v1/jobs/{id}` | 查询单个任务的状态与阶段进度 |

### 任务参数与生命周期
- `POST` 请求要求 `Authorization: Bearer <token>`、`Content-Type: application/json` 和 `Idempotency-Key`（8–128 位字母、数字、短横线或下划线；最近 100 个任务内相同键和内容返回原任务，相同键不同内容返回 `409`）。
- 允许的请求体示例：
  ```json
  {"operation":"switch","target":"bedrock"}
  ```
- `switch` 的 `target` 只能为 `java`、`bedrock`、`off`。其他 `operation` 为 `restart`、`maintain`、`refresh-status`（`refresh-status` 仅刷新公开采样，不操作游戏生命周期）。
- 任务状态：`accepted`、`running`、`succeeded`、`failed`、`interrupted`。控制器重启时将未完成任务记为 `interrupted`，不自动重放。
- 阶段进度：`checking`、`stopping`、`backup`、`backup-complete`、`starting`、`ready`、`recovery`、`completed`（按真实阶段展示，不伪造百分比）。
- 错误码：`401` 缺少或无效令牌；`403` 不接受浏览器 `Origin`；`400` 请求不合法；`409` 忙碌或幂等键冲突；`413` 请求超过 4096 字节；`404` 路由或任务不存在。

## 三、宿主机备份治理工具（`backup-ctl.py`）

位于云端 `/srv/minecraft/control/backup-ctl.py`，支持 `--json` 输出：
- `list --json`：列出自动备份与固化标签信息（默认保留最近 7 份未固化自动备份）。
- `pin <filename> --label "<说明>"` / `unpin <filename>`：固化或解除固化特定存档基线版本。
- `prune --keep 7 --json`：按保留策略清理过期非固化归档。

## 四、宿主机命令行直连维护

```powershell
ssh <your-cloud-host> 'sudo python3 /srv/minecraft/site/admin-client.py status'
ssh <your-cloud-host> 'sudo python3 /srv/minecraft/site/admin-client.py jobs'
ssh <your-cloud-host> 'sudo python3 /srv/minecraft/site/admin-client.py refresh-status'
ssh <your-cloud-host> 'sudo python3 /srv/minecraft/site/admin-client.py switch bedrock --key your-unique-request-id'
```
