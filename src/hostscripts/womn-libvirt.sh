#!/bin/sh
# WhatsOnMyNet - KVM/libvirt host report (read only). Sends host load, storage pools and VMs every 5 minutes.
# Uses "virsh -r" (read-only connection) and /proc - changes nothing. Needs: virsh, awk, curl.
# Run it once (sh womn-libvirt.sh): it sets itself up in cron. Removing: womn-libvirt-uninstall.sh.
URL=@URL@
TOKEN=@TOKEN@
PIN=@PIN@
export LC_ALL=C
@SETUP@
VIRSH="virsh -r -c qemu:///system"

esc() { printf '%s' "$1" | awk 'BEGIN{ORS=""} {gsub(/\\/,"\\\\"); gsub(/"/,"\\\""); gsub(/\t/," "); if (NR>1) print " "; print}'; }

name=$(hostname)
s1=$(grep '^cpu ' /proc/stat)
dom1=$($VIRSH domstats --cpu-total 2>/dev/null | awk -F= '/^Domain:/{d=$0; sub(/^Domain: /,"",d); gsub(/'"'"'/,"",d)} /cpu.time=/{print d"\t"$2}')
sleep 2
s2=$(grep '^cpu ' /proc/stat)
dom2=$($VIRSH domstats --cpu-total 2>/dev/null | awk -F= '/^Domain:/{d=$0; sub(/^Domain: /,"",d); gsub(/'"'"'/,"",d)} /cpu.time=/{print d"\t"$2}')
# Busy share of all CPUs between the two readings (only small numbers leave awk - no exponent format)
cpu=$(printf '%s\n%s\n' "$s1" "$s2" | awk '{t=0; for (i=2; i<=9 && i<=NF; i++) t+=$i; idle=$5+$6; if (NR==1) {t1=t; i1=idle} else {dt=t-t1; di=idle-i1; printf "%d", (dt>0 ? 100*(dt-di)/dt : 0)}}')
ncpu=$(grep -c '^processor' /proc/cpuinfo)
memkb=$(awk '/^MemTotal:/{print $2}' /proc/meminfo)
availkb=$(awk '/^MemAvailable:/{print $2}' /proc/meminfo)
memtotal=$((memkb * 1024))
memused=$(((memkb - availkb) * 1024))
uptime=$(awk '{printf "%d", $1}' /proc/uptime)

guests=""
for d in $($VIRSH list --all --uuid); do
  dn=$($VIRSH domname "$d")
  case "$($VIRSH domstate "$d")" in running*) st=running ;; paused*) st=paused ;; shut*|crashed*) st=stopped ;; *) st=unknown ;; esac
  t1=$(printf '%s\n' "$dom1" | awk -F'\t' -v n="$dn" '$1==n{print $2}')
  t2=$(printf '%s\n' "$dom2" | awk -F'\t' -v n="$dn" '$1==n{print $2}')
  c=null; [ -n "$t1" ] && [ -n "$t2" ] && c=$(awk -v a="$t1" -v b="$t2" -v n="$ncpu" 'BEGIN{printf "%d", (b-a)/(2e9*n)*100}')
  m=$($VIRSH dommemstat "$d" 2>/dev/null | awk '/^actual /{a=$2} /^available /{v=$2} /^unused /{u=$2} END{if (v>0 && u!="") printf "%d", 100*(v-u)/v; else print "null"}')
  [ "$st" = running ] || { c=null; m=null; }
  guests="$guests${guests:+,}{\"vmid\":\"$d\",\"name\":\"$(esc "$dn")\",\"node\":\"$(esc "$name")\",\"status\":\"$st\",\"cpu\":$c,\"mem\":${m:-null}}"
done

storages=""
for p in $($VIRSH pool-list --name); do
  # shellcheck disable=SC2046
  set -- $($VIRSH pool-info "$p" --bytes 2>/dev/null | awk '/^Capacity:/{c=$2} /^Allocation:/{a=$2} END{print (c=="" ? 0 : c), (a=="" ? 0 : a)}')
  [ "${1:-0}" -gt 0 ] 2>/dev/null || continue
  storages="$storages${storages:+,}{\"name\":\"$(esc "$p")\",\"node\":\"$(esc "$name")\",\"used\":$2,\"total\":$1}"
done

body="{\"nodes\":[{\"name\":\"$(esc "$name")\",\"online\":true,\"cpu\":${cpu:-0},\"memUsed\":$memused,\"memTotal\":$memtotal,\"uptime\":$uptime}],\"guests\":[$guests],\"storages\":[$storages]}"
# Which server to trust: the key of its certificate (PIN) and the keys WhatsOnMyNet named in its last answer - the one
# in use and, before it changes its certificate, the coming one: so a new certificate needs no new script
if [ "$(id -u)" = 0 ]; then CACHE=/var/cache/whatsonmynet; else CACHE=${XDG_CACHE_HOME:-$HOME/.cache}/whatsonmynet; fi
mkdir -p "$CACHE" 2>/dev/null && chmod 700 "$CACHE" 2>/dev/null
KEYS="$CACHE/libvirt-keys"
TRUST_RE='\([0-9a-f]\{16\}=sha256//[A-Za-z0-9+/]\{43\}=,\{0,1\}\)\{1,4\}'
tk=""; [ -s "$KEYS" ] && tk=$(sed -n "s|^\($TRUST_RE\)\$|\1|p" "$KEYS" | head -n 1)
pins=$(printf '%s' "$tk" | awk -F, '{ for (i = 1; i <= NF; i++) if ($i != "") o = o (o == "" ? "" : ";") substr($i, 18) } END { print o }')
tids=$(printf '%s' "$tk" | awk -F, '{ for (i = 1; i <= NF; i++) if ($i != "") o = o (o == "" ? "" : ",") substr($i, 1, 16) } END { print o }')
ALLPIN=$PIN; [ -n "$pins" ] && ALLPIN="${ALLPIN:+$ALLPIN;}$pins"
if [ -n "$ALLPIN" ]; then TLS="-k --pinnedpubkey $ALLPIN"; else TLS=""; fi
# The servers to send to: those WhatsOnMyNet named in its last answer (the one in charge first, then the other of a
# master/standby pair), then the address this script was made with - the next one when one cannot be reached or is
# not in charge (409): a takeover or a standby made master needs no new script
SERVERS="$CACHE/libvirt-servers"
own_base=$(printf '%s' "$URL" | sed -n 's|^\(https*://[^/]*\)/.*|\1|p'); url_path=${URL#"$own_base"}
bases=""
# (only with the scheme of that address: never from HTTPS to plain HTTP)
scheme=${own_base%%://*}
case "$scheme" in http|https) [ -s "$SERVERS" ] && bases=$(awk -F, -v s="$scheme" 'NR == 1 { for (i = 1; i <= NF && n < 3; i++) if (length($i) <= 270 && $i ~ ("^" s ":\\/\\/(\\[[0-9a-fA-F:]+\\]|[A-Za-z0-9.-]+)(:[0-9]+)?$") && !seen[$i]++) { printf "%s ", $i; n++ } }' "$SERVERS") ;; esac
case " $bases " in *" $own_base "*) ;; *) bases="$bases$own_base" ;; esac
code=000
for b in $bases; do
  # shellcheck disable=SC2086
  code=$(printf '%s' "$body" | curl -sS --max-time 30 $TLS -H "Authorization: Bearer $TOKEN" -H 'X-WOMN-Request: 1' ${tids:+-H "X-WOMN-Trust: $tids"} -H 'Content-Type: application/json' --data-binary @- -o "$CACHE/libvirt-answer.json" -w '%{http_code}' "$b$url_path" 2>/dev/null) || code=000
  case "$code" in 000|409|5??) continue ;; *) break ;; esac
done
if ! { [ "$code" -ge 200 ] 2>/dev/null && [ "$code" -lt 300 ]; }; then rm -f "$CACHE/libvirt-answer.json"; exit 1; fi
# the keys to trust and the servers to send to from the next run on - only from this answer, over the connection checked above
tnew=$(sed -n "s|.*\"trust\":\"\($TRUST_RE\)\".*|\1|p" "$CACHE/libvirt-answer.json" | head -n 1)
if [ -n "$tnew" ]; then printf '%s\n' "$tnew" > "$KEYS"; fi
snew=$(sed -n 's|.*"servers":"\(https\{0,1\}://[^",]\{1,260\}\(,https\{0,1\}://[^",]\{1,260\}\)\{0,2\}\)".*|\1|p' "$CACHE/libvirt-answer.json" | head -n 1)
if [ -n "$snew" ]; then printf '%s\n' "$snew" > "$SERVERS"; fi
rm -f "$CACHE/libvirt-answer.json"
