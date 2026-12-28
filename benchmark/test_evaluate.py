import tempfile
import unittest
from pathlib import Path
from evaluate import evaluate, rules, score, validate, guard, variants

class TestMapping(unittest.TestCase):
    h = ["订单号","预计实付金额","实付金额","退款金额"]
    def test_first_hit(self):
        self.assertEqual(score(rules(self.h,False),(1,3,4)), "wrong")
        self.assertEqual(score(rules(self.h),(1,3,4)), "correct")

    def test_out_of_range(self):
        for i in (0,5,True,1.0,"1",4):
            self.assertIsNone(validate(self.h,dict(order=i,paid=3,refund=4)).columns)

    def test_double(self):
        self.assertIsNone(rules(self.h+["退款金额"]).columns)

    def test_guard(self):
        bad = dict(order=1,paid=2,refund=4)
        self.assertIsNotNone(validate(self.h,bad).columns)
        self.assertIsNone(guard(self.h,bad).columns)
        self.assertIsNotNone(guard(self.h,dict(order=1,paid=3,refund=4)).columns)

    def test_layout(self):
        data = {"id":"X","headers":self.h,"gold":[1,3,4]}
        for uid,h,gold in variants(data):
            self.assertEqual(rules(h).columns,gold)

    def test_run(self):
        with tempfile.TemporaryDirectory() as t:
            rows = evaluate(Path(t))
            self.assertEqual(len(rows),96)
            self.assertEqual(len(set(r[0] for r in rows)),48)
            self.assertTrue((Path(t)/'summary.csv').is_file())
            self.assertTrue((Path(t)/'trace.csv').is_file())

