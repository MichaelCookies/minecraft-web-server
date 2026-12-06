#!/usr/bin/env bash
# 备份 MySQL 数据到仓库根的 backups/ 目录，默认保留最近 14 份。
# 用法：在 deploy 目录执行 ./backup-db.sh [保留份数]，建议由宿主机计划任务每日运行。
set -euo pipefail

cd "$(dirname "$0")"
KEEP="${1:-14}"
DEST="../backups"
mkdir -p "$DEST"
FILE="$DEST/mysql-$(date +%Y%m%d-%H%M%S).sql.gz"

docker compose exec -T mysql sh -c \
  'mysqldump --single-transaction -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"' \
  | gzip > "$FILE"

ls -1t "$DEST"/mysql-*.sql.gz | tail -n +$((KEEP + 1)) | xargs -r rm -f
echo "备份完成：$FILE"
