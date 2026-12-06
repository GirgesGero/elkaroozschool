<?php
namespace App\Services;

class ExcelParserService {
    private const MAX_XML_BYTES = 16 * 1024 * 1024; // 16 MiB uncompressed XML limit
    private const MAX_ROWS = 5000;

    public static function parseCsv(string $filePath): array {
        $rows = [];
        if (($handle = fopen($filePath, 'r')) !== false) {
            $header = fgetcsv($handle, 0, ',');
            if (!$header) {
                fclose($handle);
                return [];
            }

            if (isset($header[0]) && is_string($header[0])) {
                $header[0] = (string) preg_replace('/^\xEF\xBB\xBF/', '', $header[0]);
            }
            $header = array_map(static fn($col) => is_string($col) ? trim($col) : $col, $header);
            $headerCount = count($header);

            while (($data = fgetcsv($handle, 0, ',')) !== false) {
                if ($data === [null] || $data === []) {
                    continue;
                }
                if (count($rows) >= self::MAX_ROWS) {
                    fclose($handle);
                    throw new \RuntimeException('يتجاوز الملف الحد الأقصى لعدد الصفوف المسموح به (5000 صف)');
                }
                if (count($data) < $headerCount) {
                    $data = array_pad($data, $headerCount, '');
                } elseif (count($data) > $headerCount) {
                    $data = array_slice($data, 0, $headerCount);
                }
                $rows[] = array_combine($header, $data);
            }
            fclose($handle);
        }
        return $rows;
    }

    /**
     * Parse an .xlsx file using PHP's ZipArchive + SimpleXML (no external dependencies).
     * Bounds uncompressed XML entries against decompression bombs and disables network entities.
     */
    public static function parseXlsx(string $filePath): array {
        $zip = new \ZipArchive();
        if ($zip->open($filePath) !== true) {
            return [];
        }

        // Read shared strings (used for string cell values)
        $sharedStrings = [];
        $ssStat = $zip->statName('xl/sharedStrings.xml');
        if ($ssStat !== false) {
            $ssSize = (int) ($ssStat['size'] ?? 0);
            if ($ssSize < 0 || $ssSize > self::MAX_XML_BYTES) {
                $zip->close();
                throw new \RuntimeException('حجم بيانات Excel (sharedStrings) يتجاوز الحد الآمن');
            }
            $ssXml = $zip->getFromName('xl/sharedStrings.xml');
            if ($ssXml !== false) {
                $ss = new \SimpleXMLElement($ssXml, LIBXML_NONET | LIBXML_NOCDATA | LIBXML_COMPACT);
                foreach ($ss->si as $si) {
                    if (isset($si->t)) {
                        $sharedStrings[] = (string) $si->t;
                    } elseif (isset($si->r)) {
                        $text = '';
                        foreach ($si->r as $r) {
                            $text .= (string) $r->t;
                        }
                        $sharedStrings[] = $text;
                    } else {
                        $sharedStrings[] = '';
                    }
                }
            }
        }

        // Read first sheet
        $sheetStat = $zip->statName('xl/worksheets/sheet1.xml');
        if ($sheetStat === false) {
            $zip->close();
            return [];
        }
        $sheetSize = (int) ($sheetStat['size'] ?? 0);
        if ($sheetSize < 0 || $sheetSize > self::MAX_XML_BYTES) {
            $zip->close();
            throw new \RuntimeException('حجم ورقة عمل Excel يتجاوز الحد الآمن');
        }
        $sheetXml = $zip->getFromName('xl/worksheets/sheet1.xml');
        if ($sheetXml === false) {
            $zip->close();
            return [];
        }
        $sheet = new \SimpleXMLElement($sheetXml, LIBXML_NONET | LIBXML_NOCDATA | LIBXML_COMPACT);
        $zip->close();

        $allRows = [];
        foreach ($sheet->sheetData->row as $row) {
            if (count($allRows) > self::MAX_ROWS) {
                throw new \RuntimeException('يتجاوز الملف الحد الأقصى لعدد الصفوف المسموح به (5000 صف)');
            }
            $rowCells = [];
            $maxCol = -1;
            $fallbackIndex = 0;

            foreach ($row->c as $cell) {
                $ref = (string) $cell['r'];
                $colIndex = $fallbackIndex;
                if ($ref !== '' && preg_match('/^([A-Z]+)(\d+)$/i', $ref, $matches)) {
                    $colIndex = self::columnLetterToIndex($matches[1]);
                    $fallbackIndex = $colIndex + 1;
                } else {
                    $fallbackIndex++;
                }

                $val = (string) $cell->v;
                $cellType = (string) $cell['t'];
                if ($cellType === 's' && isset($sharedStrings[(int) $val])) {
                    $val = $sharedStrings[(int) $val];
                } elseif ($cellType === 'inlineStr' && isset($cell->is->t)) {
                    $val = (string) $cell->is->t;
                }

                $rowCells[$colIndex] = $val;
                if ($colIndex > $maxCol) {
                    $maxCol = $colIndex;
                }
            }

            if ($maxCol >= 0) {
                $cells = [];
                for ($i = 0; $i <= $maxCol; $i++) {
                    $cells[$i] = $rowCells[$i] ?? '';
                }
                $allRows[] = $cells;
            }
        }

        if (empty($allRows)) {
            return [];
        }

        $header = array_shift($allRows);
        $headerCount = count($header);
        $rows = [];
        foreach ($allRows as $data) {
            if (count($data) < $headerCount) {
                $data = array_pad($data, $headerCount, '');
            } elseif (count($data) > $headerCount) {
                $data = array_slice($data, 0, $headerCount);
            }
            $rows[] = array_combine($header, $data);
        }

        return $rows;
    }

    /**
     * Convert Excel column letters (e.g. 'A', 'B', 'Z', 'AA', 'BC') to 0-based column index.
     */
    private static function columnLetterToIndex(string $col): int {
        $col = strtoupper($col);
        $len = strlen($col);
        $index = 0;
        for ($i = 0; $i < $len; $i++) {
            $index = $index * 26 + (ord($col[$i]) - ord('A') + 1);
        }
        return $index - 1;
    }
}
