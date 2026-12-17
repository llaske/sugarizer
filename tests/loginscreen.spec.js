const fs = require('fs');
const path = require('path');
const vm = require('vm');

// Load the real component, the way the page does it with a global const
function loadLoginScreen(sugarizer) {
	const file = path.join(__dirname, '../js/screens/loginscreen.js');
	return vm.runInNewContext(fs.readFileSync(file, 'utf8') + '\n;LoginScreen', {
		Password: {}, IconButton: {}, Icon: {}, sugarizer
	});
}

describe('LoginScreen name step', () => {
	let checkIfExists;
	let screen;

	const nextWith = async (name) => {
		const sugarizer = {
			constant: { webAppType: 'web', platform: {} },
			getClientType: () => 'app',
			modules: { user: { checkIfExists } }
		};
		const component = loadLoginScreen(sugarizer);
		screen = {
			warning: { show: false, text: '' },
			isLoading: false,
			index: { minIndex: 1, currentIndex: 1, maxIndex: 3 },
			details: { serverAddress: '', name: name, password: '' },
			userType: { isNewuser: true, isLogin: false },
			consentNeed: false,
			$refs: { serverOverlay: { style: {} }, serverAddress: { setAttribute: () => {} } },
			$t: (key) => key
		};
		await component.methods.nextItem.call(screen);
	};

	beforeEach(() => {
		checkIfExists = jest.fn().mockResolvedValue(false);
	});

	it('stays on the name step when the name is only spaces', async () => {
		await nextWith('     ');
		expect(screen.index.currentIndex).toBe(1);
		expect(checkIfExists).not.toHaveBeenCalled();
	});

	it('stays on the name step when the name is empty', async () => {
		await nextWith('');
		expect(screen.index.currentIndex).toBe(1);
	});

	it('goes on with the trimmed name', async () => {
		await nextWith('  Anna ');
		expect(screen.details.name).toBe('Anna');
		expect(checkIfExists).toHaveBeenCalledWith('', 'Anna');
		expect(screen.index.currentIndex).toBeGreaterThan(1);
	});
});
