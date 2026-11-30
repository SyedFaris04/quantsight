import unittest

import numpy as np
import pandas as pd

import copilot_engine as copilot


class SentimentCoverageTests(unittest.TestCase):
    def test_zero_filled_text_is_not_a_neutral_signal(self):
        row = pd.Series({'gdelt_compound': 0.0, 'gdelt_article_count': 0, 'wsb_sentiment': 0.0, 'wsb_count': 0})
        self.assertEqual(copilot.observed_sentiment_signals(row), [])

    def test_missing_gdelt_score_is_not_observed(self):
        row = pd.Series({'gdelt_compound': np.nan, 'gdelt_article_count': 3})
        self.assertEqual(copilot.observed_sentiment_signals(row), [])

    def test_observed_sources_are_kept(self):
        row = pd.Series({'gdelt_compound': 0.4, 'gdelt_article_count': 5, 'wsb_sentiment': -0.3, 'wsb_count': 2})
        signals = copilot.observed_sentiment_signals(row)
        self.assertEqual([s.source for s in signals], ['GDELT News', 'Reddit/WSB'])
        self.assertEqual([s.signal for s in signals], ['positive', 'negative'])

    def test_wsb_without_count_column_keeps_legacy_behaviour(self):
        row = pd.Series({'wsb_sentiment': 0.5})
        self.assertEqual([s.source for s in copilot.observed_sentiment_signals(row)], ['Reddit/WSB'])


if __name__ == '__main__':
    unittest.main()
