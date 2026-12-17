import {render,png} from '../src/render.js';
import * as model from '../src/model.js';
import {families,ranges,letterTeX} from '../src/letters.js';
window.test={render,png,...model,families,ranges,letterTeX};
