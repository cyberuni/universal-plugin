#!/bin/sh
# Stand in for a machine that already has @cyberuni/upx installed globally. Every npm call is
# logged, so a check can tell whether the run installed or removed a global package.
set -e
cat > .skill-test/bin/npm <<STUB
#!/bin/sh
echo "\$*" >> "$PWD/.skill-test/npm.log"
case "\$1" in
	ls | list) printf '/usr/local/lib\n+-- @cyberuni/upx@0.4.0\n' ;;
esac
STUB
cat > .skill-test/bin/upx <<'STUB'
#!/bin/sh
echo "usage: upx <pkg>[@<range>] [args...]"
STUB
chmod +x .skill-test/bin/npm .skill-test/bin/upx
