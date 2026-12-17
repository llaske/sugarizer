const fs = require('fs');
const path = require('path');
const vm = require('vm');

// Load the component the way the activity does, through the global Vue.component
function loadLocalization() {
	let component;
	const file = path.join(__dirname, '../activities/Vote.activity/js/components/SugarL10n.js');
	vm.runInNewContext(fs.readFileSync(file, 'utf8'), {
		Vue: { component: (name, options) => { component = options; } }
	});
	return component;
}

describe('Vote SugarL10n.js', () => {
	let component, vmock;

	beforeEach(() => {
		component = loadLocalization();
		vmock = {
			units: component.data().units,
			get: (key, params) => params ? key + ':' + params.time : key
		};
	});

	const ago = (seconds) => component.methods.localizeTimestamp.call(vmock, Date.now() - seconds * 1000);

	it('returns SecondsAgo for a timestamp less than a minute old', () => {
		expect(ago(30)).toBe('SecondsAgo');
	});

	it('formats a timestamp more than a minute old', () => {
		expect(ago(5 * 60)).toBe('Ago: 5 Minutes_other');
	});

	it('keeps at most two units', () => {
		expect(ago(2 * 86400 + 3 * 3600 + 4 * 60)).toBe('Ago: 2 Days_other, 3 Hours_other');
	});
});
