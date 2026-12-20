#!/usr/bin/env bash
# Retired cron entrypoint. Leave existing crontabs harmless after upgrades.
# All automated site and LinkedIn posts now use Content Autopilot's weekly gates.
printf '%s\n' 'Scheduled publishing is managed by Pulse Content Autopilot.'
exit 0
