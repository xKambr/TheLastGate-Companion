"""Checks on the generated data. Run: python3 -m unittest discover -s companion/tools -p 'test_*.py'"""
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SERVER = ROOT.parent / "Source" / "Server"


def load(name):
    return json.loads((ROOT / "data" / f"{name}.json").read_text(encoding="utf-8"))["data"]


class DataTests(unittest.TestCase):
    def test_every_listed_quest_is_kept(self):
        source = (SERVER / "svr_do.c").read_text(encoding="latin-1")
        rows = [line for line in source.splitlines()
                if re.match(r"\s*m = display_quest\(", line) and '"???"' not in line]
        self.assertEqual(len(rows), len(load("quests")))

    def test_every_pole_is_kept(self):
        source = (SERVER / "svr_do.c").read_text(encoding="latin-1")
        rows = re.findall(r"^\s*m = display_pole\(", source, re.M)
        self.assertEqual(len(rows), sum(len(pole["exp"]) for pole in load("exploration")["poles"]))

    def test_skill_rewards_are_real_skills_or_known_abilities(self):
        known = {skill["name"] for skill in load("skills")}
        known |= {"Lockpicking", "Sense Magic", "Value Appraisal", "Spell Knowledge"}
        for quest in load("quests"):
            if quest["reward"] and quest["reward"]["type"] == "skill":
                self.assertIn(quest["reward"]["name"], known, quest["giver"])

    def test_requests_name_the_right_giver(self):
        """quest2[k] and quest3[k] are paired with the giver tags by number, so the tag's own comment must agree."""
        driver = (SERVER / "driver.c").read_text(encoding="latin-1")
        listed = (SERVER / "svr_do.c").read_text(encoding="latin-1")
        for quest, slot, giver in re.findall(r'm = display_quest\([^"]*?(quest[23])\[\s*(\d+)\][^"]*"([^"?]+)"', listed):
            tag = int(slot) + (101 if quest == "quest2" else 133)
            comment = re.search(rf'"#quest{tag}"\)==0\)([^\n]*)', driver)
            if comment and giver not in ("Diplomat", "Tacticia") and tag > 122:
                self.assertIn(giver[:5], comment[1])

    def test_no_unformatted_text(self):
        for path in (ROOT / "data").glob("*.json"):
            found = re.findall(r".{0,40}(?:%[-+\d.]*[ds]\b|%%).{0,20}", path.read_text(encoding="utf-8"))
            self.assertEqual([], found[:3], path.name)

    def test_gem_pairs_are_unique(self):
        pairs = [tuple(enchant["gems"]) for enchant in load("enchants") if "gems" in enchant]
        self.assertEqual(91, len(pairs))
        self.assertEqual(91, len(set(pairs)))

    def test_table_sizes(self):
        self.assertEqual([12] * 10, [len(tree["nodes"]) for tree in load("skill_trees")])
        self.assertEqual(22, len(load("tarot")))
        self.assertEqual(25, len(load("ranks")))


if __name__ == "__main__":
    unittest.main()
