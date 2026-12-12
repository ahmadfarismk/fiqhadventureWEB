extends "res://tests/review_base.gd"
## FlyHigh KAFA uniform characters (Dec 2026): pemain_L and pemain_P side by side in front of the camera.

func run() -> void:
	var p: Node3D = Game.player
	p.visible = false
	var cam := get_viewport().get_camera_3d()
	var fwd := -cam.global_transform.basis.z
	fwd.y = 0
	fwd = fwd.normalized()
	var right := fwd.cross(Vector3.UP)
	var base := cam.global_position + fwd * 4.2
	base.y = p.global_position.y
	for i in 2:
		var av := Avatar.new_avatar(Avatar.PRESETS["pemain_L" if i == 0 else "pemain_P"])
		get_tree().current_scene.add_child(av)
		av.global_position = base + right * (i - 0.5) * 1.6
		av.look_at(cam.global_position * Vector3(1, 0, 1) + Vector3(0, av.global_position.y, 0), Vector3.UP, true)
	await wait(1.0)
	await shot("kafa_chars")
