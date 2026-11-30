# 存储路径速查（本地 / 远程）

一份文档说清「代码、配置、日志、数据库、上传文件、服务器配置」分别在哪。

- **本地**：开发机，仓库根目录记为 `<项目根>/`
- **远程**：服务器上一个环境对应一个部署目录，记为 `<DEPLOY_DIR>`（如 `/opt/systembase-pre`），应用名记为 `<APP_NAME>`（如 `systembase-pre`）；两者都来自 `deploy/envs/remote-<名字>.env` 的部署段。同一台机器部署多个环境时，两者必须都不同

路径主要由环境变量决定：`LOG_DIR`（日志）、`UPLOAD_DIR`（上传文件）、`DATABASE_URL`（库名）、`DEPLOY_DIR` / `APP_NAME`（部署位置）、`SITE_PORT` / `SITE_DOMAIN` / `SITE_PATH`（Nginx 站点）。

> 具体某台服务器的 IP、域名、同机其他应用等**实例信息不要写进本文**（框架会被复制到多个项目）；请记在各自项目的运维文档里。

---

## 一、总览对照表

| 类别 | 本地（local） | 远程（remote-*） |
| --- | --- | --- |
| 代码 | `<项目根>/` | `<DEPLOY_DIR>/current` → `releases/<版本号>`（软链） |
| 配置文件 | `deploy/envs/local.env`（`apps/server/.env` 是指向它的软链） | `<DEPLOY_DIR>/shared/.env` |
| 后端日志 | `apps/server/logs/app.YYYY-MM-DD.log` | `<DEPLOY_DIR>/shared/logs/app.YYYY-MM-DD.log` |
| 前端（浏览器）日志 | 同目录 `web.YYYY-MM-DD.log` | 同左 |
| 进程输出 | `.run/server.log`、`.run/web.log` | `<DEPLOY_DIR>/shared/pm2/{out,error}.log` |
| 数据库 | 本机 MySQL，库名取 `local.env` 的 `DATABASE_URL` | 服务器 MySQL（或外部数据库），库名取该环境 env 的 `DATABASE_URL` |
| 数据库备份 | `backup/local/*.sql.gz` | 服务器 `<DEPLOY_DIR>/shared/backup/*.sql.gz`；`db-backup` 会拉回本地 `backup/<环境>/` |
| 上传文件 | `apps/server/uploads/` | `<DEPLOY_DIR>/shared/uploads/`（各版本目录的 `uploads` 软链到这里，跨版本保留） |
| 前端产物 | 不构建（Vite dev server） | `<DEPLOY_DIR>/current/apps/web/dist/` |
| Nginx 配置 | — | 站点 server 块 + `/etc/nginx/snippets/<APP_NAME>-locations.conf`（见第四节） |

---

## 二、本地（开发环境）

| 用途 | 路径 | 说明 |
| --- | --- | --- |
| 环境配置（唯一来源） | `deploy/envs/local.env` | 启动时同步为 `apps/server/.env`（Mac/Linux 软链，Windows 复制） |
| 后端运行日志 | `apps/server/logs/app.YYYY-MM-DD.log` | 每天一个，超过 `LOG_KEEP_DAYS`（默认 30）天自动清理 |
| 前端（浏览器）日志 | `apps/server/logs/web.YYYY-MM-DD.log` | 浏览器上报，靠 `traceId` 与后端日志串联 |
| 后端进程输出 | `.run/server.log` | `nest start --watch` 的输出；`./sb.sh local logs` 跟踪 |
| 前端进程输出 | `.run/web.log` | Vite dev server 输出 |
| 进程号 | `.run/server.pid`、`.run/web.pid` | `./sb.sh local stop` 据此结束进程 |
| 构建期临时配置 | `.run/env.<环境>.XXXXXX` | 远程发布时由 env 剔除部署段生成，权限 600，退出即删 |
| 本机构建锁 | `.run/build.lock/` | 同一工作目录同时只允许一个远程发布在构建 |
| 数据库备份 | `backup/local/<库名>_<时间>[_备注].sql.gz` | 保留 `KEEP_BACKUP_DAYS`（默认 7）天 |
| 上传文件 | `apps/server/uploads/` | `UPLOAD_DIR` 默认相对路径 `uploads`（相对后端运行目录） |
| 端口 | 后端 `PORT`（默认 3000）、前端 `WEB_PORT`（默认 5173） | 在 `local.env` 修改；临时覆盖前端端口：`SB_WEB_PORT=xxxx ./sb.sh local start` |

常用命令：

```bash
./sb.sh local start                 # 启动后端 + 前端
./sb.sh local logs                  # 跟踪 .run/server.log
./sb.sh local db-backup 备注         # → backup/local/
./sb.sh local db-list               # 列出本地备份
./sb.sh local db-restore backup/local/xxx.sql.gz
tail -f apps/server/logs/app.$(date +%F).log
```

---

## 三、远程环境

### 3.1 部署目录结构

```
<DEPLOY_DIR>/
├── current -> releases/<版本号>             # 软链，指向当前版本（Nginx / PM2 都用它）
├── releases/
│   ├── <版本号>/                             # 每个版本一份完整运行目录（14 位时间戳）
│   │   ├── apps/server/dist/                # 后端编译产物
│   │   ├── apps/server/prisma/              # schema + 全部迁移 SQL
│   │   ├── apps/server/.env    -> shared/.env
│   │   ├── apps/server/logs    -> shared/logs
│   │   ├── apps/server/uploads -> shared/uploads
│   │   ├── apps/web/dist/                   # 前端产物（Nginx 直接指向这里）
│   │   ├── deploy/server/                   # 服务器端脚本（随版本走）
│   │   ├── RELEASE                          # 版本信息（健康检查校验 release 字段）
│   │   └── .env.snapshot                    # 该版本发布时的配置快照（rollback 时恢复）
│   ├── <版本号>.failed/                      # 最近一次健康检查失败的版本现场（只留 1 个）
│   └── …（保留 KEEP_RELEASES 个，默认 5）
├── releases.log                             # 发布 / 回滚记录
├── .deploy.lock                             # 发布 / 回滚互斥锁
└── shared/                                  # 跨版本共享，切换版本不丢
    ├── .env                                 # 应用配置（600），每次发布随包刷新
    ├── .env.prev                            # 上一次的配置，发布失败 / 回滚时还原
    ├── logs/                                # app.*.log / web.*.log
    ├── pm2/                                 # PM2 的 out.log / error.log（logrotate 轮转）
    ├── uploads/                             # 上传文件
    ├── backup/                              # mysqldump 备份 + cron.log
    └── deploy-logs/                         # 每次发布的完整输出（.log / .rc / .pid，保留 20 次）
```

### 3.2 日志

| 类型 | 路径 | 查看 |
| --- | --- | --- |
| 后端应用日志 | `shared/logs/app.YYYY-MM-DD.log` | `./sb.sh <环境> logs [ERROR\|WARN] [日期]` |
| 前端日志 | `shared/logs/web.YYYY-MM-DD.log` | 管理端「系统日志」页 |
| PM2 输出 | `shared/pm2/out.log`、`error.log` | `./sb.sh <环境> logs pm2`（启动失败 / 异常退出看这里） |
| 发布输出 | `shared/deploy-logs/<版本号>.log` | `./sb.sh <环境> deploy-log [版本号]` |
| 发布 / 回滚记录 | `releases.log` | `./sb.sh <环境> releases` |
| Nginx 访问 / 错误 | `/var/log/nginx/access.log`、`error.log` | 登录服务器查看 |

### 3.3 数据库

| 项 | 来源 |
| --- | --- |
| 库名 / 账号 / 密码 | 该环境 env 的 `DATABASE_URL`；数据库在本机（`127.0.0.1` / `localhost`）时，`init` 会按它建库、建账号（`localhost` 与 `127.0.0.1` 各一个）并授权 |
| MySQL root 密码 | env 部署段 `DB_ROOT_PASS`；首次安装自动重置的随机密码保存在 `/root/.mysql-root-pass`（600） |
| 迁移执行记录 | 目标库的 `_prisma_migrations` 表（`./sb.sh <环境> migrate-status` 查看） |
| 每日备份任务 | `/etc/cron.d/<APP_NAME>-db-backup`（发布时安装） |

```bash
./sb.sh <环境> db-backup 发版前   # 服务器 mysqldump → 拉回 backup/<环境>/
./sb.sh <环境> db-restore backup/<环境>/xxx.sql.gz
```

备份双份留存：服务器 `shared/backup/` 保留 `KEEP_BACKUP_DAYS`（默认 7）天，本地 `backup/<环境>/` 长期保留（已 gitignore）。

---

## 四、服务器上的系统配置文件

### 4.1 Nginx

| 文件 | 说明 |
| --- | --- |
| `/etc/nginx/snippets/<APP_NAME>-locations.conf` | 路由片段（API 反代 / 静态资源 / SPA 回退），按 env 生成 |
| `/etc/nginx/conf.d/<APP_NAME>.conf` 或 `sites-available/<APP_NAME>` | 本应用独立站点的 server 块（`SITE_PORT` / `SITE_DOMAIN`） |
| 共享域名的宿主站点 | 配置了 `SITE_PATH` 子路径且与已有站点同域名时，只在宿主 server 块里注入一行 `include …-locations.conf;`（带 `# managed by systembase(<APP_NAME>)` 标记） |
| `/etc/nginx/sb-disabled/` | 被停用的发行版默认站点的备份 |

修改方式：

- **不要手改**脚本生成的站点文件和 snippet——每次 `deploy` 都会按 env 重新生成。改端口 / 域名 / 子路径，改 env 的 `SITE_PORT` / `SITE_DOMAIN` / `SITE_PATH` 后重新发布
- 例外：已被 certbot 改写（含 `ssl_certificate`）的站点文件，脚本检测到会保留不覆盖

### 4.2 HTTPS 证书

`./sb.sh <环境> ssl <域名>`：certbot 申请证书 + 301 跳转 + 自动续期，证书在 `/etc/letsencrypt/live/<域名>/`。子路径部署（`SITE_PATH`）不适用。

### 4.3 PM2

| 文件 | 说明 |
| --- | --- |
| `<DEPLOY_DIR>/current/deploy/server/ecosystem.config.js` | 进程定义（进程名 `<APP_NAME>-server`） |
| `/etc/systemd/system/pm2-<用户>.service` | 开机自启（`pm2 resurrect`） |
| `~/.pm2/dump.pm2` | 进程清单快照（`pm2 save` 写入） |
| `/etc/logrotate.d/<APP_NAME>` | `shared/pm2/*.log` 与 `shared/backup/cron.log` 的轮转（发布时安装） |

---

## 五、注意事项

1. **跨版本保留的只有 `shared/`**：`releases/<版本号>` 里的文件会随版本切换失效，需要持久化的（配置、日志、上传、备份）都在 `shared/`
2. **改配置的唯一入口是本地 env 文件**：改 `deploy/envs/<环境>.env` → `./sb.sh <环境> deploy`；不要直接改服务器 `shared/.env`（下次发布会被覆盖，`./sb.sh <环境> doctor` 可比对差异）
3. **子路径部署改 `SITE_PATH` 必须重新 deploy**：前端 `base`、路由、API 前缀在构建期固定，只改服务器 Nginx 不生效
4. **日志只落文件不落库**：登录日志、操作日志、任务执行记录都在 `LOG_DIR`，排障按 `traceId` 串联前后端
5. **不要提交**：`deploy/envs/*.env`（含密码）、`backup/`（含业务数据）、`.run/`、日志、上传目录均已 gitignore，只提交模板 `*.env.example`
6. 端口规划：同机多个应用 / 环境时，各自 env 的 `PORT`（后端）与 `SITE_PORT`（Nginx）不能冲突，云服务器还要在安全组放行对外端口

---

## 六、本地仓库里的相关配置

| 类别 | 文件 | 说明 |
| --- | --- | --- |
| 环境配置（唯一来源） | `deploy/envs/local.env`、`remote-<名字>.env` | 提交的是模板 `local.env.example` / `remote.env.example`，实际文件 gitignore |
| 统一入口 | `sb.sh` / `sb.ps1` → `start-local.*`、`deploy.sh` / `deploy.ps1` | 本地与远程全部命令 |
| 服务器端脚本 | `deploy/server/*.sh` | 发布、运维、Nginx、SSL、数据库 |
| Nginx 模板 | `deploy/server/nginx-site.conf`、`nginx-locations.conf` | 占位符由 env 填充 |
| PM2 模板 | `deploy/server/ecosystem.config.js` | 应用名、日志路径 |
| 数据库 schema | `apps/server/prisma/schema.prisma` | 改模型 → `make db-migrate name=xxx` |
| 配置项定义与默认值 | `apps/server/src/core/config/env.validation.ts` | 所有环境变量的校验与默认值 |
| 前端构建 | `apps/web/vite.config.ts` | 端口、`base`（子路径部署由 `SB_BASE_PATH` 注入） |
| 提交卡口 | `.githooks/pre-commit` | `./sb.sh setup-hooks` 启用 |
