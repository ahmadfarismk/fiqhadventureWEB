extends Node
## Signal hub. Every module talks through events instead of referencing each other.
## Bus.emit_event("wuduk_sah", {"id": 1});  Bus.on("wuduk_sah", func(d): ...);  await Bus.wait("wuduk_sah")

signal fired(event_name: String, data: Dictionary)

var _subs: Dictionary = {}  # event name -> Array[Callable]


func emit_event(event_name: String, data: Dictionary = {}) -> void:
	var list: Array = _subs.get(event_name, [])
	for c: Callable in list.duplicate():
		if not c.is_valid():
			list.erase(c)
		elif c.get_argument_count() == 0:
			c.call()
		else:
			c.call(data)
	fired.emit(event_name, data)


## Subscribe. The callable may take 0 args or 1 (the data dictionary).
func on(event_name: String, callable: Callable) -> void:
	if not _subs.has(event_name):
		_subs[event_name] = []
	_subs[event_name].append(callable)


func off(event_name: String, callable: Callable) -> void:
	if _subs.has(event_name):
		_subs[event_name].erase(callable)


## Suspend until the event fires once; returns its data dictionary.
func wait(event_name: String) -> Dictionary:
	while true:
		var r: Array = await fired
		if r[0] == event_name:
			return r[1]
	return {}
