# Adapted rules

The simulation uses a compact set of numeric templates adapted from the English 2014 collection in [5e-bits/5e-database](https://github.com/5e-bits/5e-database/tree/a6212beb4b278917c2cff41c2b04c4ef4f3e0d6f/src/2014/en). See [the repository license](5e-database-LICENSE.md).

The importer read 334 monsters, 319 spells, 237 equipment records and 362 magic items. Nine encounter templates map hit points, strength and dexterity to real-time combat health and damage. Three elemental effects translate damage dice and area sizes to game values. Equipment prices, weapon die size, healing and potion rarity informed the workshop. The names, faction conflicts, dialogue and story events use Lumina's own setting. No source bestiary or spell prose is bundled.

Run `python tools/adapt-srd.py` from the project directory to rebuild the template file from the pinned source. The game uses the built version offline.
 
This work includes material taken from the System Reference Document 5.1 (“SRD 5.1”) by Wizards of
the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The
SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at
https://creativecommons.org/licenses/by/4.0/legalcode.
