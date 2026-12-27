"""Offline checks for the Ollama panel and stream adapter."""
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

SOURCE = Path(__file__).resolve().parents[1] / 'desktop' / 'PocketLab'
sys.path.insert(0, str(SOURCE))
import assistant


class OllamaInterface(unittest.TestCase):
    def test_defaults_and_limits(self):
        self.assertEqual(assistant.ollama_settings({}), {
            'keep_alive': '2m', 'options': {'temperature': 0.2, 'num_predict': 1024}})
        for opts in (None, [], {'temperature': True}, {'temperature': float('nan')},
                     {'temperature': -0.1}, {'maxTokens': 100000}, {'keepAlive': '-1'},
                     {'endpoint': 'https://example.org'}, {'options': {'num_gpu': 100}}):
            with self.subTest(opts=opts), self.assertRaises(ValueError):
                assistant.ollama_settings({'settings': opts})

    def test_loaded_and_offline_models(self):
        tags = {'models': [
            {'name': 'lab:tiny', 'size': 400, 'details': {
                'parameter_size': '1B', 'quantization_level': 'Q4_0'}},
            {'name': 'lab:small'}, {'name': 'alias', 'remote_host': 'remote'},
            {'name': 'other', 'remote_model': 'other'}, {'name': 'demo:cloud'}]}
        running = {'models': [{'name': 'lab:tiny', 'size_vram': 275, 'context_length': 4096}]}
        with patch.object(assistant, 'request', side_effect=[tags, running]):
            rows = assistant.models('ollama')
        self.assertEqual([row['name'] for row in rows], ['lab:tiny', 'lab:small'])
        self.assertTrue(rows[0]['loaded'])
        self.assertEqual(rows[0]['quantization'], 'Q4_0')
        self.assertEqual(rows[0]['vram'], 275)
        self.assertEqual(rows[0]['context'], 4096)
        self.assertFalse(rows[1]['loaded'])
        with patch.object(assistant, 'request', side_effect=[tags, ValueError('no ps')]):
            self.assertIsNone(assistant.models('ollama')[0]['loaded'])

    def test_chat_stream(self):
        task = assistant.Job('ollama', 'chat', 'lab:tiny', {
            'prompt': 'Help', 'context': 'print(1)', 'settings': {
                'temperature': 0.5, 'maxTokens': 512, 'keepAlive': '0'}})
        stream = [{'message': {'thinking': 'internal text'}},
                  {'message': {'content': 'Part one'}},
                  {'message': {'content': ' and two'}, 'done': True, 'eval_count': 10,
                   'eval_duration': 500000000, 'prompt_eval_count': 12, 'done_reason': 'length'}]
        with patch.object(task, 'lines', return_value=stream) as request:
            task.chat()
        path, body = request.call_args.args
        self.assertEqual(path, '/api/chat')
        self.assertEqual(body['keep_alive'], 0)
        self.assertEqual(body['options'], {'temperature': 0.5, 'num_predict': 512})
        self.assertIn('print(1)', body['messages'][-1]['content'])
        self.assertEqual(task.state['text'], 'Part one and two')
        self.assertNotIn('internal text', str(task.snapshot()))
        self.assertEqual(task.state['tps'], 20)
        self.assertEqual(task.state['prompt_tokens'], 12)
        self.assertTrue(task.state['truncated'])

    def test_interrupted_stream_and_pull(self):
        task = assistant.Job('ollama', 'chat', 'lab:tiny', {'prompt': 'test'})
        with patch.object(task, 'lines', return_value=[{'message': {'content': 'part'}}]):
            with self.assertRaisesRegex(ValueError, 'before finishing'):
                task.chat()
        pull = assistant.Job('ollama', 'pull', 'lab:tiny', {})
        fragments = [{'status': 'pulling', 'digest': 'first', 'completed': 15, 'total': 40},
                     {'status': 'pulling', 'digest': 'first', 'completed': 40, 'total': 40},
                     {'status': 'pulling', 'digest': 'second', 'completed': 23, 'total': 23},
                     {'status': 'success'}]
        with patch.object(pull, 'lines', return_value=fragments):
            pull.pull()
        self.assertEqual(pull.state['completed'], 63)
        self.assertEqual(pull.state['total'], 63)

    def test_history_and_phone_boundaries(self):
        history = [{'role':'user', 'content':str(i)} for i in range(10)]
        dialog = assistant.messages({'prompt':'Now', 'history':history})
        self.assertEqual([m['content'] for m in dialog[1:-1]], list('456789'))
        ctrl = assistant.Controller()
        with patch.object(assistant, 'request') as request:
            for path, extra in [('/ai-delete', {'confirm':'lab'}), ('/ai-start', {'action':'pull'})]:
                with self.assertRaises(ValueError):
                    ctrl.dispatch(path, {'model':'lab', **extra}, phone=True)
            request.assert_not_called()
