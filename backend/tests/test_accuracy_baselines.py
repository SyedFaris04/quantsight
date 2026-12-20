"""Every accuracy shown or handed to the assistant must travel with always-UP on the same rows."""
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import pandas as pd

import chatbot_engine as chat
import copilot_engine as copilot

# main.py needs the serving stack; CI also runs this file in its serving job.
SERVING = all(importlib.util.find_spec(name) for name in ['dotenv', 'vaderSentiment', 'yfinance'])
main = __import__('main') if SERVING else None

MODELS = list(copilot.PREDICTION_FILES)
# ticker, outcome (1 = price rose), votes of the four models
ROWS = [('AAA', 1, (1, 1, 1, 1)), ('AAA', 1, (1, 1, 1, 1)), ('AAA', 1, (0, 0, 0, 0)),  # all agree
        ('BBB', 1, (1, 1, 1, 0)), ('BBB', 0, (1, 1, 1, 0)), ('BBB', 0, (0, 0, 0, 1)),  # three agree
        ('BBB', 1, (1, 1, 0, 0)), ('BBB', 0, (1, 1, 0, 0))]                            # tied


class BaselineCase(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        folder = Path(temp.name)
        base = pd.DataFrame({'ticker': [r[0] for r in ROWS], 'date': [f'2024-01-{i:02d}' for i in range(1, 9)]})
        base.assign(signal=[r[1] for r in ROWS]).to_csv(folder / 'features.csv', index=False)
        files = {}
        for i, model in enumerate(MODELS):
            files[model] = folder / f'{model}.csv'
            base.assign(predicted_signal=[r[2][i] for r in ROWS]).to_csv(files[model], index=False)
        copilot.clear_data_caches()
        self.addCleanup(copilot.clear_data_caches)
        for target, values in [(copilot.PREDICTION_FILES, files),
                               (copilot.FEATURE_FILES, {'finance': folder / 'features.csv'})]:
            patcher = patch.dict(target, values)
            patcher.start()
            self.addCleanup(patcher.stop)


class AgreementTests(BaselineCase):
    def test_each_level_reports_always_up_on_its_own_rows(self):
        table = copilot.compute_agreement_reliability()
        self.assertEqual({k: (v['accuracy'], v['always_up_accuracy']) for k, v in table.items()},
                         {'Strong': (66.7, 100.0), 'Moderate': (66.7, 33.3), 'Mixed': (50.0, 50.0)})

    def test_statement_follows_the_numbers_and_never_advises_a_trade(self):
        table = copilot.compute_agreement_reliability()
        text = {level: copilot.agreement_statement(level, row) for level, row in table.items()}
        self.assertIn('did not beat', text['Strong'])
        self.assertIn('33.4 points higher', text['Moderate'])
        self.assertIn('reused', text['Moderate'])
        self.assertIn('no majority direction', text['Mixed'])
        for level, statement in text.items():
            self.assertIn(f"{table[level]['always_up_accuracy']}%", statement)
            for word in ['edge', 'conviction', 'size positions']:
                self.assertNotIn(word, statement)

    def test_vote_record_scores_the_majority_vote_beside_always_up(self):
        vote = copilot.four_model_vote_record()
        self.assertEqual(vote['overall'], {'n': 8, 'correct': 5, 'accuracy': 62.5,
                                           'always_up_accuracy': 62.5, 'beats_always_up': False})
        self.assertEqual(vote['by_agreement']['three_of_four'], {'n': 3, 'accuracy': 66.7, 'always_up_accuracy': 33.3})
        self.assertEqual(set(vote['by_agreement']), {'all_four', 'three_of_four', 'split_two_two'})


class TrackRecordTests(BaselineCase):
    def test_one_stock_has_the_baseline_of_the_same_rows(self):
        record = copilot.get_accuracy_track_record('bbb', recent_n=2)
        first = record['models'][0]
        self.assertEqual(first['overall'], {'n': 5, 'correct': 3, 'accuracy': 60.0,
                                            'always_up_accuracy': 40.0, 'beats_always_up': True})
        self.assertEqual(first['recent'], {'n': 2, 'correct': 1, 'accuracy': 50.0,
                                           'always_up_accuracy': 50.0, 'beats_always_up': False})

    def test_without_a_ticker_all_stocks_are_scored(self):
        record = copilot.get_accuracy_track_record()
        self.assertIsNone(record['ticker'])
        self.assertEqual(len(record['models']), 4)
        self.assertEqual(record['models'][0]['overall'], {'n': 8, 'correct': 5, 'accuracy': 62.5,
                                                          'always_up_accuracy': 62.5, 'beats_always_up': False})
        self.assertNotIn('recent', record['models'][0])


@unittest.skipUnless(SERVING, 'serving dependencies not installed')
class AssistantToolTests(BaselineCase):
    def setUp(self):
        super().setUp()
        latest = {m: pd.DataFrame({'ticker': ['AAA', 'BBB'], 'date': pd.to_datetime(['2024-12-20'] * 2),
                                   'predicted_signal': [1, 1], 'confidence': [60.0, 55.0],
                                   'signal_label': ['BUY', 'BUY']}).set_index('ticker', drop=False) for m in MODELS}
        patcher = patch.object(main, '_cache', {'tickers': ['AAA', 'BBB'], 'latest_prediction_rows': latest,
                                                'news': pd.DataFrame(), 'timeline_latest': {'2015': latest}})
        patcher.start()
        self.addCleanup(patcher.stop)

    def call(self, name, **args):
        return main.TOOL_EXECUTORS[name](**args)

    def test_ticker_list_carries_its_count(self):
        self.assertEqual(self.call('list_tickers'), {'count': 2, 'tickers': ['AAA', 'BBB']})

    def test_track_record_always_includes_the_all_stock_result(self):
        one = self.call('get_track_record', ticker='aaa')
        self.assertEqual(one['models'][0]['overall']['always_up_accuracy'], 100.0)
        self.assertFalse(one['all_stocks'][0]['overall']['beats_always_up'])
        self.assertEqual(one['four_model_vote']['overall']['accuracy'], 62.5)
        self.assertLess(len(json.dumps(one)), chat.MAX_TOOL_RESULT_CHARS)
        self.assertEqual(self.call('get_track_record')['all_stocks'], one['all_stocks'])
        self.assertIn('error', self.call('get_track_record', ticker='ZZZ'))

    def test_market_overview_works_outside_a_web_request(self):
        result = self.call('get_market_overview')
        self.assertEqual(result['kpis']['buy_signals'], 2)
        self.assertEqual(result['timeline'], '2015')
        self.assertIn('snapshot', result)

    def test_live_record_uses_the_website_window_and_fits_the_limit(self):
        bulky = [{'id': i, 'note': 'x' * 400} for i in range(40)]
        summary = {'available': True, 'days': 90, 'accuracy_pct': 50.9, 'always_up_accuracy_pct': 45.5,
                   'evidence': {'rows': bulky}, 'recent_resolved': bulky, 'recent_pending': bulky, 'recent': bulky}
        with patch.object(main.prediction_tracker, 'get_summary', return_value=summary) as read:
            result = self.call('get_live_track_record')
        read.assert_called_once_with(days=90)
        self.assertEqual((result['accuracy_pct'], result['always_up_accuracy_pct'], result['always_down_accuracy_pct']),
                         (50.9, 45.5, 54.5))
        self.assertIn('one model', result['scope'])
        self.assertLess(len(json.dumps(result)), chat.MAX_TOOL_RESULT_CHARS)


    def test_model_reasons_are_the_verified_treeshap_shares(self):
        shares = [('market_volatility', -.2059), ('cmf_20', .1517), ('rsi_rel_market', .0917), ('clv', -.0887), ('atr', -.0462)]
        saved = {'ticker': 'AAA', 'date': '2024-12-20', 'method': 'XGBoost native TreeSHAP', 'direction': 'SELL',
                 'baseline': .2152, 'raw_margin': -.1405, 'verified': True,
                 'features': [{'feature': f, 'value': 1.0, 'contribution': c} for f, c in shares]}
        with patch.object(main, 'get_attribution', return_value=saved) as read:
            result = self.call('get_model_reasons', ticker='aaa', model=None)
            read.assert_called_once_with('AAA', 'xgb_finance')
            self.assertEqual([x['input'] for x in result['toward_down']], ['market_volatility', 'clv', 'atr'])
            self.assertEqual(result['toward_up'][0]['input'], 'cmf_20')
            self.assertIn('not causes', result['note'])
            saved['verified'] = False
            self.assertIn('error', self.call('get_model_reasons', ticker='AAA'))
        self.assertIn('error', self.call('get_model_reasons', ticker='ZZZ'))


class AssistantPromptTests(unittest.TestCase):
    def test_assistant_must_quote_the_baseline_and_may_omit_the_ticker(self):
        self.assertIn('always-UP', chat.SYSTEM_PROMPT)
        self.assertIn('four_model_vote', chat.SYSTEM_PROMPT)
        tool = next(t['function'] for t in chat.TOOLS if t['function']['name'] == 'get_track_record')
        self.assertEqual(tool['parameters']['required'], [])
        # The model sends "ticker": null when it has no stock; the provider rejects that unless allowed.
        self.assertIn('null', tool['parameters']['properties']['ticker']['type'])
        live = next(t['function'] for t in chat.TOOLS if t['function']['name'] == 'get_live_track_record')
        self.assertIn('one model', live['description'])
        self.assertIn('get_model_reasons', [t['function']['name'] for t in chat.TOOLS])

    def test_arguments_a_tool_does_not_declare_are_dropped(self):
        tools = {'get_live_track_record': lambda: {'accuracy_pct': 50.9}, 'get_track_record': lambda ticker=None: ticker}
        self.assertEqual(chat._execute_tool('get_live_track_record', {'accuracy_pct': 99}, tools), {'accuracy_pct': 50.9})
        self.assertEqual(chat._execute_tool('get_track_record', {'ticker': 'AAPL', 'days': 5}, tools), 'AAPL')
        self.assertIn('Unknown tool', chat._execute_tool('trade', {}, tools)['error'])


if __name__ == '__main__':
    unittest.main()
