/** @jest-environment node */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const main = fs.readFileSync(path.join(__dirname, '../main.js'), 'utf8');

// Run the Electron entry point without opening a window.
function loadLocale(language, files) {
	const readFile = jest.fn((file, encoding, callback) => {
		const contents = files[path.basename(file)];
		if (contents === undefined) {
			callback({ code: 'ENOENT', errno: -2 });
		} else {
			callback(null, contents);
		}
	});
	const init = jest.fn((options, callback) => callback(null));
	const modules = {
		electron: { app: { on: jest.fn(), getLocale: () => language } },
		fs: { readFile },
		path,
		'./lib/i18next.min.js': { init }
	};
	const error = jest.fn();
	const ready = vm.runInNewContext(main, {
		__dirname: path.join(__dirname, '..'),
		require: name => modules[name],
		console: { error }
	});
	return { ready, readFile, init, error };
}

describe('Electron locale loading', () => {
	it('loads English when a regional locale is missing on POSIX', async () => {
		const { ready, init } = loadLocale('en-US', { 'en.json': '{"Save":"Save"}' });
		await ready;
		expect(init).toHaveBeenCalledTimes(1);
		expect(init.mock.calls[0][0].resources.en.translation.Save).toBe('Save');
	});

	it('keeps a supported locale', async () => {
		const { ready, init } = loadLocale('fr', { 'fr.json': '{"Save":"Enregistrer"}' });
		await ready;
		expect(init.mock.calls[0][0].lng).toBe('fr');
	});

	it('stops if English is also missing', async () => {
		const { ready, init, readFile, error } = loadLocale('en-US', {});
		await ready;
		expect(readFile).toHaveBeenCalledTimes(2);
		expect(init).not.toHaveBeenCalled();
		expect(error).toHaveBeenCalledTimes(1);
	});

	it('does not initialize with invalid translation data', async () => {
		const { ready, init, readFile, error } = loadLocale('fr', { 'fr.json': '{' });
		await ready;
		expect(readFile).toHaveBeenCalledTimes(1);
		expect(init).not.toHaveBeenCalled();
		expect(error).toHaveBeenCalledTimes(1);
	});
});
