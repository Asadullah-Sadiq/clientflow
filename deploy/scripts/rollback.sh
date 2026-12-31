#!/bin/bash
# Administrator-only rollback. Both releases must have passed activation.
source /usr/local/lib/clientflow/release.sh || exit 1

[[ $# == 0 ]] || fail "Rollback takes no arguments"
begin_release
[[ -n $old_current && -n $old_previous && $old_current != "$old_previous" ]] ||
    fail "No distinct previous release available"
activate "$old_previous"
