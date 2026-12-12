class_name CreatureAttack
extends Resource
## One attack a creature can perform.
##
## A species composes its moveset by naming attack resources in its
## CreatureSpecies, so adding a move never adds a branch to Creature's state
## machine. The shared body calls these methods and owns the state, the target
## and the cooldown bookkeeping; the attack owns only what makes it distinct.
##
## Contract:
##   can_start() - per-frame gate: range, line of sight, approach requirements
##   begin()     - fresh per-use memory (a Dictionary) plus any setup
##   advance()   - one physics tick; returns true when the move is over
##   cancel()    - interrupted (leash pull, death); must leave a legal pose
##   phase()     - 0..1 for animation
##
## The shipped behaviours are a bite (contact, windup, one strike) and a leap
## (scripted arc, landing strike). Future moves stay out of Creature:
##   - projectile: can_start() checks range and a clear line and never requires
##     contact; advance() spawns and ticks its own projectile node.
##   - charge: begin() locks a direction; advance() pushes the body through the
##     shared collision-checked movement helpers.
##   - heavy attack: same shape as a bite with a longer windup and a recovery
##     window that makes the creature vulnerable.
## None of them need a new State in Creature.

@export var id: StringName = &"attack"
@export var damage := 10.0
## Seconds before this creature may use the attack again.
@export var interval := 1.0
@export var min_range := 0.0
@export var max_range := 2.9


## Whether the attack may start right now.
func can_start(creature: Creature, distance: float) -> bool:
	if creature == null or creature.target == null:
		return false
	return distance >= min_range and distance <= max_range


## Fresh per-use state. The creature passes the same dictionary back to
## advance(), cancel() and phase().
func begin(_creature: Creature) -> Dictionary:
	return {"time": 0.0}


## Advances the move by one physics tick. Returns true when it has finished and
## the creature should decide again.
func advance(creature: Creature, memory: Dictionary, delta: float) -> bool:
	memory["time"] = float(memory.get("time", 0.0)) + delta
	creature.hold_still()
	return true


## Interruption hook. Attacks that moved the body must restore its pose here.
func cancel(_creature: Creature, _memory: Dictionary) -> void:
	pass


## 0..1 through the move, for animation.
func phase(memory: Dictionary) -> float:
	return float(memory.get("time", 0.0))
