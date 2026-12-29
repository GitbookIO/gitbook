import { describe, expect, it } from 'bun:test';

import { type CodeSampleInput, codeSampleGenerators, parseHostAndPath } from './code-samples';

it('should parse host and path on url strings properly', () => {
    const testUrls = [
        '//example.com/path',
        '//sub.example.com',
        '//example:8080/v1/test',
        'ftp://domain.com',
        '//example.com/com.example',
        'https://example.com/path.com/another.com',
        'example.com/firstPath/secondPath',
    ];

    expect(testUrls.map(parseHostAndPath)).toEqual([
        {
            host: 'example.com',
            path: '/path',
        },

        {
            host: 'sub.example.com',
            path: '/',
        },

        {
            host: 'example:8080',
            path: '/v1/test',
        },

        {
            host: 'domain.com',
            path: '/',
        },

        {
            host: 'example.com',
            path: '/com.example',
        },

        {
            host: 'example.com',
            path: '/path.com/another.com',
        },

        {
            host: 'example.com',
            path: '/firstPath/secondPath',
        },
    ]);
});

const exampleEndpointUrl = new URL('https://example.com/path');

describe('curL code sample generator', () => {
    const generator = codeSampleGenerators.find((g) => g.id === 'curl');

    expect(generator).toBeDefined();

    it('should format application/x-www-form-urlencoded body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: {
                key: 'value',
            },
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            "curl -L \\\n  --url 'https://example.com/path' \\\n  --header 'Content-Type: application/x-www-form-urlencoded' \\\n  --data 'key=value'"
        );
    });

    it('should format application/json body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'application/json',
            },
            body: {
                key: 'value',
            },
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            "curl -L \\\n  --url 'https://example.com/path' \\\n  --header 'Content-Type: application/json' \\\n  --data '{\n    \"key\": \"value\"\n  }'"
        );
    });

    it('should format application/xml body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'application/xml',
            },
            body: '<key>value</key>',
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            "curl -L \\\n  --url 'https://example.com/path' \\\n  --header 'Content-Type: application/xml' \\\n  --data-binary $'<key>value</key>'"
        );
    });

    it('should convert json to xml body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'application/xml',
            },
            body: '{ "key": "value" }',
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            "curl -L \\\n  --url 'https://example.com/path' \\\n  --header 'Content-Type: application/xml' \\\n  --data-binary $'<?xml version=1.0?>\n  <key>value</key>\n  '"
        );
    });

    it('should format application/graphql body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'application/graphql',
            },
            body: '{ key }',
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            "curl -L \\\n  --url 'https://example.com/path' \\\n  --header 'Content-Type: application/json' \\\n  --data '\"{ key }\"'"
        );
    });

    it('should format text/csv body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'text/csv',
            },
            body: 'key,value',
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            "curl -L \\\n  --url 'https://example.com/path' \\\n  --header 'Content-Type: text/csv' \\\n  --data-binary $'key,value'"
        );
    });

    it('should format application/pdf body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'application/pdf',
            },
            body: 'file',
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            "curl -L \\\n  --url 'https://example.com/path' \\\n  --header 'Content-Type: application/pdf' \\\n  --data-binary '@file'"
        );
    });

    it('should format text/plain body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'text/plain',
            },
            body: 'value',
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            "curl -L \\\n  --url 'https://example.com/path' \\\n  --header 'Content-Type: text/plain' \\\n  --data 'value'"
        );
    });

    it('should format multipart/form-data body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'multipart/form-data',
            },
            body: {
                key: 'value',
            },
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            "curl -L \\\n  --url 'https://example.com/path' \\\n  --header 'Content-Type: multipart/form-data' \\\n  --form 'key=value'"
        );
    });
});

describe('javascript code sample generator', () => {
    const generator = codeSampleGenerators.find((g) => g.id === 'javascript');

    expect(generator).toBeDefined();

    it('should format application/x-www-form-urlencoded body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: {
                key: 'value',
            },
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'const params = new URLSearchParams();\n\nparams.append("key", "value");\n\nconst response = await fetch(\'https://example.com/path\', {\n    method: \'GET\',\n    headers: {\n      "Content-Type": "application/x-www-form-urlencoded"\n    },\n    body: params.toString()\n});\n\nconst data = await response.json();'
        );
    });

    it('should format application/json body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'application/json',
            },
            body: {
                key: 'value',
            },
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'const response = await fetch(\'https://example.com/path\', {\n    method: \'GET\',\n    headers: {\n      "Content-Type": "application/json"\n    },\n    body: JSON.stringify({\n      "key": "value"\n    })\n});\n\nconst data = await response.json();'
        );
    });

    it('should format application/xml body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'application/xml',
            },
            body: '<key>value</key>',
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'const xml = `\n    <key>value</key>`;\n\nconst response = await fetch(\'https://example.com/path\', {\n    method: \'GET\',\n    headers: {\n      "Content-Type": "application/xml"\n    },\n    body: xml\n});\n\nconst data = await response.json();'
        );
    });

    it('should convert json to xml body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'application/xml',
            },
            body: '{ "key": "value" }',
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'const xml = `\n    <?xml version=1.0?>\n    <key>value</key>\n`;\n\nconst response = await fetch(\'https://example.com/path\', {\n    method: \'GET\',\n    headers: {\n      "Content-Type": "application/xml"\n    },\n    body: xml\n});\n\nconst data = await response.json();'
        );
    });

    it('should format application/graphql body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'application/graphql',
            },
            body: '{ key }',
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'const query = `\n    { key }`;\n\nconst response = await fetch(\'https://example.com/path\', {\n    method: \'GET\',\n    headers: {\n      "Content-Type": "application/graphql"\n    },\n    body: JSON.stringify(query)\n});\n\nconst data = await response.json();'
        );
    });

    it('should format text/csv body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'text/csv',
            },
            body: 'key,value',
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'const csv = `\n    key,value`;\n\nconst response = await fetch(\'https://example.com/path\', {\n    method: \'GET\',\n    headers: {\n      "Content-Type": "text/csv"\n    },\n    body: csv\n});\n\nconst data = await response.json();'
        );
    });

    it('should format application/pdf body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'application/pdf',
            },
            body: 'file',
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'const formData = new FormData();\n\nformData.append("file", "file");\n\nconst response = await fetch(\'https://example.com/path\', {\n    method: \'GET\',\n    headers: {\n      "Content-Type": "application/pdf"\n    },\n    body: formData\n});\n\nconst data = await response.json();'
        );
    });

    it('should format text/plain body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'text/plain',
            },
            body: 'value',
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'const response = await fetch(\'https://example.com/path\', {\n    method: \'GET\',\n    headers: {\n      "Content-Type": "text/plain"\n    },\n    body: "value"\n});\n\nconst data = await response.json();'
        );
    });

    it('should format multipart/form-data body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'multipart/form-data',
            },
            body: {
                key: 'value',
            },
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'const formData = new FormData();\n\nformData.append("key", "value");\n\nconst response = await fetch(\'https://example.com/path\', {\n    method: \'GET\',\n    headers: {\n      "Content-Type": "multipart/form-data"\n    },\n    body: formData\n});\n\nconst data = await response.json();'
        );
    });
});

describe('python code sample generator', () => {
    const generator = codeSampleGenerators.find((g) => g.id === 'python');

    expect(generator).toBeDefined();

    it('should format application/x-www-form-urlencoded body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: {
                key: 'value',
            },
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'import requests\n\nresponse = requests.get(\n    "https://example.com/path",\n    headers={"Content-Type":"application/x-www-form-urlencoded"},\n    data={\n      "key": "value"\n    }\n)\n\ndata = response.json()'
        );
    });

    it('should format application/json body properly', () => {
        const input: CodeSampleInput = {
            method: 'POST',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'application/json',
            },
            body: {
                key: 'value',
                truethy: true,
                falsey: false,
                nullish: null,
            },
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'import json\nimport requests\n\nresponse = requests.post(\n    "https://example.com/path",\n    headers={"Content-Type":"application/json"},\n    data=json.dumps({\n      "key": "value",\n      "truethy": True,\n      "falsey": False,\n      "nullish": None\n    })\n)\n\ndata = response.json()'
        );
    });

    it('should format application/xml body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'application/xml',
            },
            body: '<key>value</key>',
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'import requests\n\nresponse = requests.get(\n    "https://example.com/path",\n    headers={"Content-Type":"application/xml"},\n    data="<key>value</key>"\n)\n\ndata = response.json()'
        );
    });

    it('should convert json to xml body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'application/xml',
            },
            body: '{ "key": "value" }',
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'import requests\n\nresponse = requests.get(\n    "https://example.com/path",\n    headers={"Content-Type":"application/xml"},\n    data="<?xml version=1.0?>\\n<key>value</key>\\n"\n)\n\ndata = response.json()'
        );
    });

    it('should format application/graphql body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'application/graphql',
            },
            body: '{ key }',
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'import requests\n\nresponse = requests.get(\n    "https://example.com/path",\n    headers={"Content-Type":"application/graphql"},\n    data="{ key }"\n)\n\ndata = response.json()'
        );
    });

    it('should format text/csv body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'text/csv',
            },
            body: 'key,value',
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'import requests\n\nresponse = requests.get(\n    "https://example.com/path",\n    headers={"Content-Type":"text/csv"},\n    data="key,value"\n)\n\ndata = response.json()'
        );
    });

    it('should format application/pdf body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'application/pdf',
            },
            body: 'file',
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'import requests\n\nfiles = {\n    "file": "file",\n}\n\nresponse = requests.get(\n    "https://example.com/path",\n    headers={"Content-Type":"application/pdf"},\n    files=files\n)\n\ndata = response.json()'
        );
    });

    it('should format text/plain body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'text/plain',
            },
            body: 'value',
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'import requests\n\nresponse = requests.get(\n    "https://example.com/path",\n    headers={"Content-Type":"text/plain"},\n    data="value"\n)\n\ndata = response.json()'
        );
    });

    it('should format multipart/form-data body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'multipart/form-data',
            },
            body: {
                key: 'value',
            },
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'import requests\n\nfiles = {\n    "key": "value",\n}\n\nresponse = requests.get(\n    "https://example.com/path",\n    headers={"Content-Type":"multipart/form-data"},\n    files=files\n)\n\ndata = response.json()'
        );
    });

    it.each(['QUERY', 'TRACE'])('should use requests.request for %s', (method) => {
        const output = generator?.generate({
            method,
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
        });

        expect(output).toBe(
            `import requests\n\nresponse = requests.request(\n    "${method}",\n    "https://example.com/path",\n)\n\ndata = response.json()`
        );
    });
});

describe('http code sample generator', () => {
    const generator = codeSampleGenerators.find((g) => g.id === 'http');

    expect(generator).toBeDefined();

    it('should format application/x-www-form-urlencoded body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: {
                key: 'value',
            },
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'GET /path HTTP/1.1\nHost: example.com\nContent-Type: application/x-www-form-urlencoded\nContent-Length: 15\nAccept: */*\n\n"key=\'value\'"'
        );
    });

    it('should format application/json body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'application/json',
            },
            body: {
                key: 'value',
            },
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'GET /path HTTP/1.1\nHost: example.com\nContent-Type: application/json\nContent-Length: 15\nAccept: */*\n\n{\n  "key": "value"\n}'
        );
    });

    it('should format application/xml body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'application/xml',
            },
            body: '<key>value</key>',
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'GET /path HTTP/1.1\nHost: example.com\nContent-Type: application/xml\nContent-Length: 18\nAccept: */*\n\n"<key>value</key>"'
        );
    });

    it('should convert json to xml body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'application/xml',
            },
            body: '{ "key": "value" }',
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'GET /path HTTP/1.1\nHost: example.com\nContent-Type: application/xml\nContent-Length: 24\nAccept: */*\n\n"<?xml version=1.0?>\n<key>value</key>\n"'
        );
    });

    it('should format application/graphql body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'application/graphql',
            },
            body: '{ key }',
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'GET /path HTTP/1.1\nHost: example.com\nContent-Type: application/graphql\nContent-Length: 9\nAccept: */*\n\n"{ key }"'
        );
    });

    it('should format text/csv body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'text/csv',
            },
            body: 'key,value',
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'GET /path HTTP/1.1\nHost: example.com\nContent-Type: text/csv\nContent-Length: 11\nAccept: */*\n\n"key,value"'
        );
    });

    it('should format application/pdf body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'application/pdf',
            },
            body: 'file',
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'GET /path HTTP/1.1\nHost: example.com\nContent-Type: application/pdf\nContent-Length: 6\nAccept: */*\n\n"file"'
        );
    });

    it('should format text/plain body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'text/plain',
            },
            body: 'value',
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'GET /path HTTP/1.1\nHost: example.com\nContent-Type: text/plain\nContent-Length: 7\nAccept: */*\n\n"value"'
        );
    });

    it('should format multipart/form-data body properly', () => {
        const input: CodeSampleInput = {
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                'Content-Type': 'multipart/form-data',
            },
            body: {
                key: 'value',
            },
        };

        const output = generator?.generate(input);

        expect(output).toBe(
            'GET /path HTTP/1.1\nHost: example.com\nContent-Type: multipart/form-data\nContent-Length: 15\nAccept: */*\n\n{\n  "key": "value"\n}'
        );
    });
});

describe('powershell code sample generator', () => {
    const generator = codeSampleGenerators.find((g) => g.id === 'powershell');

    expect(generator).toBeDefined();

    const generate = (headers: Record<string, string>, body?: unknown) =>
        generator?.generate({
            method: 'POST',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers,
            body,
        });

    it('should pass Content-Type with -ContentType and other headers with -Headers', () => {
        const output = generator?.generate({
            method: 'GET',
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
            headers: {
                Authorization: 'Bearer token',
                'Content-Type': 'application/json',
            },
        });

        expect(output).toBe(
            "$headers = @{\n    'Authorization' = 'Bearer token'\n}\n\n$response = Invoke-RestMethod `\n    -Uri 'https://example.com/path' `\n    -Method GET `\n    -Headers $headers `\n    -ContentType 'application/json'"
        );
    });

    it('should format application/json body properly', () => {
        expect(generate({ 'Content-Type': 'application/json' }, { key: 'value' })).toBe(
            "$body = '{\n  \"key\": \"value\"\n}'\n\n$response = Invoke-RestMethod `\n    -Uri 'https://example.com/path' `\n    -Method POST `\n    -ContentType 'application/json' `\n    -Body $body"
        );
    });

    it('should preserve falsy JSON bodies such as false and 0', () => {
        expect(generate({ 'Content-Type': 'application/json' }, false)).toBe(
            "$body = 'false'\n\n$response = Invoke-RestMethod `\n    -Uri 'https://example.com/path' `\n    -Method POST `\n    -ContentType 'application/json' `\n    -Body $body"
        );
        expect(generate({ 'Content-Type': 'application/json' }, 0)).toBe(
            "$body = '0'\n\n$response = Invoke-RestMethod `\n    -Uri 'https://example.com/path' `\n    -Method POST `\n    -ContentType 'application/json' `\n    -Body $body"
        );
    });

    it('should format application/x-www-form-urlencoded body properly', () => {
        expect(
            generate({ 'Content-Type': 'application/x-www-form-urlencoded' }, { key: 'value' })
        ).toBe(
            "$body = @{\n    'key' = 'value'\n}\n\n$response = Invoke-RestMethod `\n    -Uri 'https://example.com/path' `\n    -Method POST `\n    -ContentType 'application/x-www-form-urlencoded' `\n    -Body $body"
        );
    });

    it('should format multipart/form-data body properly', () => {
        expect(generate({ 'Content-Type': 'multipart/form-data' }, { key: 'value' })).toBe(
            "$form = @{\n    'key' = 'value'\n}\n\n$response = Invoke-RestMethod `\n    -Uri 'https://example.com/path' `\n    -Method POST `\n    -Form $form"
        );
    });

    it('should convert json to xml body properly', () => {
        expect(generate({ 'Content-Type': 'application/xml' }, '{ "key": "value" }')).toBe(
            "$body = '<?xml version=1.0?>\n<key>value</key>\n'\n\n$response = Invoke-RestMethod `\n    -Uri 'https://example.com/path' `\n    -Method POST `\n    -ContentType 'application/xml' `\n    -Body $body"
        );
    });

    it('should format application/graphql body properly', () => {
        expect(generate({ 'Content-Type': 'application/graphql' }, '{ key }')).toBe(
            "$body = '\"{ key }\"'\n\n$response = Invoke-RestMethod `\n    -Uri 'https://example.com/path' `\n    -Method POST `\n    -ContentType 'application/json' `\n    -Body $body"
        );
    });

    it('should format text/csv body properly', () => {
        expect(generate({ 'Content-Type': 'text/csv' }, 'key,value\nkey2,value2')).toBe(
            "$body = 'key,value\nkey2,value2'\n\n$response = Invoke-RestMethod `\n    -Uri 'https://example.com/path' `\n    -Method POST `\n    -ContentType 'text/csv' `\n    -Body $body"
        );
    });

    it('should format application/pdf body properly', () => {
        expect(generate({ 'Content-Type': 'application/pdf' }, 'file')).toBe(
            "$response = Invoke-RestMethod `\n    -Uri 'https://example.com/path' `\n    -Method POST `\n    -ContentType 'application/pdf' `\n    -InFile 'file'"
        );
    });

    it('should format text/plain body properly', () => {
        expect(generate({ 'Content-Type': 'text/plain' }, 'value')).toBe(
            "$body = 'value'\n\n$response = Invoke-RestMethod `\n    -Uri 'https://example.com/path' `\n    -Method POST `\n    -ContentType 'text/plain' `\n    -Body $body"
        );
    });

    it('should format application/yaml body properly', () => {
        expect(generate({ 'Content-Type': 'application/yaml' }, { key: 'value' })).toBe(
            "$body = 'key: value\n'\n\n$response = Invoke-RestMethod `\n    -Uri 'https://example.com/path' `\n    -Method POST `\n    -ContentType 'application/yaml' `\n    -Body $body"
        );
    });

    it('should escape single quotes and keep $ and backticks literal', () => {
        const output = generate(
            { 'Content-Type': 'text/plain', 'X-Note': "it's $HOME" },
            "it's `n $env:PATH \u2019quoted\u2019"
        );

        expect(output).toContain("    'X-Note' = 'it''s $HOME'");
        expect(output).toContain("$body = 'it''s `n $env:PATH \u2019\u2019quoted\u2019\u2019'");
    });

    it('should not escape quotes inside prefill placeholders', () => {
        const output = generator?.generate({
            method: 'GET',
            url: {
                origin: "$$__X-GITBOOK-PREFILL[(user.url) ?? 'https://example.com']__$$",
                path: '/path',
            },
            headers: {
                Authorization: "Bearer $$__X-GITBOOK-PREFILL[(user.token) ?? 'TOKEN']__$$",
            },
        });

        expect(output).toBe(
            "$headers = @{\n    'Authorization' = 'Bearer $$__X-GITBOOK-PREFILL[(user.token) ?? 'TOKEN']__$$'\n}\n\n$response = Invoke-RestMethod `\n    -Uri '$$__X-GITBOOK-PREFILL[(user.url) ?? 'https://example.com']__$$/path' `\n    -Method GET `\n    -Headers $headers"
        );
    });

    it.each([
        ['TRACE', '-Method TRACE'],
        ['QUERY', '-CustomMethod QUERY'],
    ])('should call the API with %s', (method, parameter) => {
        const output = generator?.generate({
            method,
            url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
        });

        expect(output).toBe(
            `$response = Invoke-RestMethod \`\n    -Uri 'https://example.com/path' \`\n    ${parameter}`
        );
    });
});

describe('serialized bodies', () => {
    it.each([
        ['http', 'Content-Length: 11\nAccept: */*\n\na\n\'b\' \\ "c"'],
        ['curl', `--data-binary $'a\\n\\'b\\' \\\\ "c"'`],
        ['javascript', 'body: "a\\n\'b\' \\\\ \\"c\\""'],
        ['python', 'data="a\\n\'b\' \\\\ \\"c\\""'],
        ['powershell', `$body = 'a\n''b'' \\ "c"'`],
    ])('should send the body as is with %s', (id, expected) => {
        const output = codeSampleGenerators
            .find((generator) => generator.id === id)
            ?.generate({
                method: 'POST',
                url: { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname },
                headers: { 'Content-Type': 'application/json' },
                body: `a\n'b' \\ "c"`,
                isBodySerialized: true,
            });

        expect(output).toContain(expected);
    });
});

it('should keep the casing of custom methods', () => {
    for (const { generate } of codeSampleGenerators) {
        const url = { origin: exampleEndpointUrl.origin, path: exampleEndpointUrl.pathname };
        expect(generate({ method: 'Notify', url })).toContain('Notify');
    }
});
