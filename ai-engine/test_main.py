import os
import unittest

# Keep unit tests isolated from the developer's private .env file.
os.environ["PYTHON_DOTENV_DISABLED"] = "1"

from main import AnalyzeRequest, SourceFile, calculate_complexity  # noqa: E402


class ComplexityTests(unittest.TestCase):
    def test_counts_nonblank_noncomment_lines_and_decisions(self):
        metric = calculate_complexity("# note\nif ready:\n    for item in items:\n        use(item)\n", "src/example.py")
        self.assertEqual(metric.filePath, "src/example.py")
        self.assertEqual(metric.linesOfCode, 3)
        self.assertEqual(metric.cyclomaticComplexity, 3)
        self.assertEqual(metric.level, "LOW")

    def test_analyze_request_accepts_file_batches(self):
        request = AnalyzeRequest(language="mixed", files=[SourceFile(path="src/a.py", code="pass")])
        self.assertEqual(request.files[0].path, "src/a.py")

    def test_analyze_request_rejects_empty_source(self):
        with self.assertRaises(ValueError):
            AnalyzeRequest(language="python", code=" ")

    def test_analyze_request_rejects_too_many_files(self):
        files = [SourceFile(path=f"{index}.py", code="pass") for index in range(11)]
        with self.assertRaises(ValueError):
            AnalyzeRequest(language="python", files=files)


if __name__ == "__main__":
    unittest.main()
