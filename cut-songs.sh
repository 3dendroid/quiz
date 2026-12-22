#!/usr/bin/env bash
# Вырезает отрывки для раунда «Угадай мелодию» и кладёт их в public/audio/song01..song10.mp3.
# Запуск: ./cut-songs.sh [папка с песнями]   (по умолчанию ~/Downloads)
# Песни ищутся по названию в имени файла, регистр не важен.

SRC="${1:-$HOME/Downloads}"
OUT="$(cd "$(dirname "$0")" && pwd)/public/audio"
LENGTH=15 # длина отрывка в секундах

# номер | начало отрывка (мин:сек) | что искать в имени файла | другой вариант имени
SONGS=(
  "01|0:00|billie*jean|billie*jean"
  "02|0:18|dancing*queen|dancing*queen"
  "03|0:00|группа*крови|gruppa*krovi"
  "04|0:00|99*luftballons|luftballons"
  "05|0:00|viva*la*vida|viva*vida"
  "06|0:00|dynamite|dynamite"
  "07|0:55|bohemian*rhapsody|bohemian"
  "08|1:00|крошка*моя|kroshka*moya"
  "09|0:00|shape*of*you|shape*of*you"
  "10|0:00|gangnam*style|gangnam"
)

command -v ffmpeg >/dev/null || { echo "Нет ffmpeg. Установите: sudo apt-get install -y ffmpeg"; exit 1; }
[ -d "$SRC" ] || { echo "Нет папки: $SRC"; exit 1; }

failed=0
for song in "${SONGS[@]}"; do
  IFS='|' read -r num start name alt <<< "$song"
  file=$(find "$SRC" -maxdepth 2 -type f \( -iname "*$name*" -o -iname "*$alt*" \) |
    grep -iE '\.(mp3|m4a|flac|ogg|opus|wav|webm)$' | sort | head -n 1)
  if [ -z "$file" ]; then
    echo "✗ song$num: не нашёл файл «${name//\*/ }»"
    failed=1
  elif ffmpeg -nostdin -loglevel error -y -ss "$start" -t "$LENGTH" -i "$file" -vn -map_metadata -1 \
    -af "afade=t=in:d=0.5,afade=t=out:st=$((LENGTH - 1)):d=1" -q:a 2 "$OUT/song$num.mp3"; then
    echo "✓ song$num: $(basename "$file"), с $start"
  else
    echo "✗ song$num: не удалось обработать $file"
    failed=1
  fi
done
[ "$failed" = 0 ] && echo "Готово: все 10 песен в $OUT"
exit "$failed"
